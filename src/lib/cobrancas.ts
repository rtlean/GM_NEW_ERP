import "server-only";
import { obterClienteServidor } from "./supabase/server";
import { listarImoveisParaSelecao } from "./imoveis";
import { listarContratosAtivosNaCompetencia } from "./contratos";
import { planejarCobrancas, type CobrancaPlanejada } from "./cobrancas-gerar-regras";
import { calcularCobrancaComLancamentos, proximaCompetencia, type ResultadoCalculoCobranca } from "./cobrancas-saldo-regras";
import { chaveOwnerImovel, gravarSaldoAutomatico, itensDeLocatariosNaCompetencia } from "./lancamentos";
import { buscarFechamentoAberto, exigirRelatorioAberto, locadoresFechados } from "./fechamento-guarda";
import { calcularPagamento, type StatusEscolhido } from "./cobrancas-pagamento-regras";

// Gerar cobranças do mês (US-4.1). Grava em monthly_entries (uma linha por contrato e competência).
// Os lançamentos do locatário (débito soma, crédito abate) entram em charges_cents e pending_cents.
// Crédito que sobra vira saldo do mês seguinte (lançamento automático, categoria "Outras").
// Toda consulta filtra company_id = 1.

const EMPRESA_ID = 1;
const TAMANHO_LOTE = 100;

export type ResumoGeracao = { criadas: number; jaExistentes: number; totalCentavos: number };

export type EntradaGerar = {
  competencia: string;
  usuarioId: number;
  /** Lista opcional de contratos (US-4.9). Sem lista, gera para todos os contratos ativos, como na US-4.1. */
  contratoIds?: number[];
};

export async function gerarCobrancasDoMes({ competencia, usuarioId, contratoIds }: EntradaGerar): Promise<ResumoGeracao> {
  const db = obterClienteServidor();
  const [contratosTodos, imoveis] = await Promise.all([listarContratosAtivosNaCompetencia(competencia), listarImoveisParaSelecao()]);
  const escolhidos = contratoIds ? new Set(contratoIds) : null;
  const contratos = escolhidos ? contratosTodos.filter((c) => escolhidos.has(c.id)) : contratosTodos;
  const locadorDoImovel = new Map(imoveis.map((i) => [i.id, i.ownerId]));

  const { data: existentes, error: erroExistentes } = await db
    .from("monthly_entries")
    .select("contract_id")
    .eq("company_id", EMPRESA_ID)
    .eq("competence", competencia)
    .not("contract_id", "is", null);
  if (erroExistentes) throw new Error("Não foi possível verificar as cobranças do mês.");
  const comCobranca = new Set((existentes ?? []).map((e) => e.contract_id as number));

  const validos = contratos.filter((c) => c.tenantId !== null && c.propertyId !== null);
  const semLocador = validos.filter((c) => !locadorDoImovel.get(c.propertyId as number));
  if (semLocador.length > 0) {
    throw new Error(`Há contrato sem locador no imóvel (contrato ${semLocador[0].id}). Corrija o imóvel antes de gerar.`);
  }

  const resultado = planejarCobrancas(
    validos.map((c) => ({
      id: c.id,
      ownerId: locadorDoImovel.get(c.propertyId as number) as number,
      tenantId: c.tenantId as number,
      propertyId: c.propertyId as number,
      aluguelCentavos: c.aluguelCentavos,
    })),
    competencia,
    comCobranca,
  );
  if (!resultado.ok) throw new Error(resultado.erro);
  // Locador com o mês fechado não ganha cobrança nova (dez/2026).
  const fechados = await locadoresFechados(competencia);
  const plano = { ...resultado.plano, criar: resultado.plano.criar.filter((c) => !fechados.has(c.ownerId)) };

  // Lançamentos do locatário do mês, uma vez só, e o valor final de cada cobrança nova.
  const itens = await itensDeLocatariosNaCompetencia(competencia);
  const calculos = new Map<number, ResultadoCalculoCobranca>();
  for (const c of plano.criar) {
    const it = itens.get(chaveOwnerImovel(c.ownerId, c.propertyId)) ?? { debitosCentavos: 0, creditosCentavos: 0 };
    calculos.set(
      c.contratoId,
      calcularCobrancaComLancamentos({ aluguelCentavos: c.aluguelCentavos, debitosCentavos: it.debitosCentavos, creditosCentavos: it.creditosCentavos, pagoCentavos: 0 }),
    );
  }

  for (let i = 0; i < plano.criar.length; i += TAMANHO_LOTE) {
    const lote = plano.criar.slice(i, i + TAMANHO_LOTE);
    // Trava única já existe no banco (contract_id, competence). Se outro clique gravou antes, a linha é ignorada, sem erro.
    const { error } = await db
      .from("monthly_entries")
      .upsert(
        lote.map((c) => linhaDaCobranca(c, calculos.get(c.contratoId) as ResultadoCalculoCobranca, usuarioId)),
        { onConflict: "contract_id,competence", ignoreDuplicates: true },
      );
    if (error) {
      const detalhe = `${error.message}${error.details ? ` | ${error.details}` : ""}${error.hint ? ` | dica: ${error.hint}` : ""}`;
      if (i === 0) {
        throw new Error(`Nenhuma cobrança foi gravada. Motivo do banco: ${detalhe}`);
      }
      throw new Error(
        `Parte das cobranças foi gravada (${i} de ${plano.criar.length}) e a geração parou. Motivo do banco: ${detalhe}. Confira o mês antes de gerar de novo. Avise o dono do projeto.`,
      );
    }
  }

  // Crédito que não coube no mês vira saldo do mês seguinte.
  for (const c of plano.criar) {
    const calculo = calculos.get(c.contratoId) as ResultadoCalculoCobranca;
    if (calculo.excedenteCentavos > 0) {
      await aplicarExcedente({ ownerId: c.ownerId, imovelId: c.propertyId, competencia, excedenteCentavos: calculo.excedenteCentavos, usuarioId });
    }
  }

  const evento = {
    company_id: EMPRESA_ID,
    user_id: usuarioId,
    entity: "charge",
    entity_id: null,
    action: "charges.generated",
    metadata: JSON.stringify({ competencia, criadas: plano.criar.length, jaExistentes: plano.jaExistentes, totalCentavos: plano.totalCentavos }),
  };
  // Regra do projeto: não apagar registro de negócio. Se a auditoria falhar duas vezes, as cobranças ficam gravadas e o erro avisa.
  const primeira = await db.from("audit_events").insert(evento);
  if (primeira.error) {
    const segunda = await db.from("audit_events").insert(evento);
    if (segunda.error) throw new Error("As cobranças foram geradas, mas não foi possível registrar na auditoria. Avise o dono do projeto.");
  }

  return { criadas: plano.criar.length, jaExistentes: plano.jaExistentes, totalCentavos: plano.totalCentavos };
}

function linhaDaCobranca(c: CobrancaPlanejada, calculo: ResultadoCalculoCobranca, usuarioId: number) {
  return {
    company_id: EMPRESA_ID,
    contract_id: c.contratoId,
    owner_id: c.ownerId,
    tenant_id: c.tenantId,
    property_id: c.propertyId,
    competence: c.competencia,
    due_date: c.vencimento,
    rent_cents: c.aluguelCentavos,
    paid_cents: 0,
    charges_cents: calculo.chargesCents,
    pending_cents: calculo.pendingCents,
    status: "open" as const,
    created_by: usuarioId,
  };
}

/** Grava o excedente como saldo do mês seguinte e, se mudou, recalcula a cobrança daquele mês (se já existir). */
async function aplicarExcedente({
  ownerId,
  imovelId,
  competencia,
  excedenteCentavos,
  usuarioId,
}: {
  ownerId: number;
  imovelId: number;
  competencia: string;
  excedenteCentavos: number;
  usuarioId: number;
}): Promise<void> {
  const destino = proximaCompetencia(competencia);
  const mudou = await gravarSaldoAutomatico({
    ownerId,
    imovelId,
    competenciaOrigem: competencia,
    competenciaDestino: destino,
    valorCentavos: excedenteCentavos,
    usuarioId,
  });
  if (mudou) await recalcularCobrancaDoImovel({ ownerId, imovelId, competencia: destino, usuarioId });
}

/**
 * Recalcula a cobrança de um locatário (imóvel do locador) numa competência, a partir dos lançamentos atuais.
 * Não mexe em cobrança já paga ou cancelada: o histórico fica como foi cobrado. Sem cobrança gerada, não faz nada.
 */
export async function recalcularCobrancaDoImovel({
  ownerId,
  imovelId,
  competencia,
  usuarioId,
}: {
  ownerId: number;
  imovelId: number;
  competencia: string;
  usuarioId: number;
}): Promise<void> {
  const db = obterClienteServidor();
  const { data: cobrancas, error } = await db
    .from("monthly_entries")
    .select("id, rent_cents, paid_cents, charges_cents, pending_cents, status")
    .eq("company_id", EMPRESA_ID)
    .eq("owner_id", ownerId)
    .eq("property_id", imovelId)
    .eq("competence", competencia);
  if (error) throw new Error("Não foi possível carregar a cobrança do mês.");
  if (!cobrancas || cobrancas.length === 0) return;
  if (cobrancas.length > 1) throw new Error("Há mais de uma cobrança deste imóvel no mês. Confira antes de lançar.");

  // Mês fechado: a cobrança já foi para o locador e não muda.
  if (await buscarFechamentoAberto(ownerId, competencia)) return;
  const cobranca = cobrancas[0];
  if (cobranca.status === "paid" || cobranca.status === "cancelled") return;

  const it = (await itensDeLocatariosNaCompetencia(competencia)).get(chaveOwnerImovel(ownerId, imovelId)) ?? { debitosCentavos: 0, creditosCentavos: 0 };
  const calculo = calcularCobrancaComLancamentos({
    aluguelCentavos: cobranca.rent_cents,
    debitosCentavos: it.debitosCentavos,
    creditosCentavos: it.creditosCentavos,
    pagoCentavos: cobranca.paid_cents,
  });
  if (calculo.chargesCents !== cobranca.charges_cents || calculo.pendingCents !== cobranca.pending_cents) {
    const { error: erroAtualizar } = await db
      .from("monthly_entries")
      .update({ charges_cents: calculo.chargesCents, pending_cents: calculo.pendingCents })
      .eq("id", cobranca.id);
    if (erroAtualizar) throw new Error("Não foi possível atualizar a cobrança do mês.");
  }

  await aplicarExcedente({ ownerId, imovelId, competencia, excedenteCentavos: calculo.excedenteCentavos, usuarioId });
}

/** Recalcula as cobranças dos imóveis tocados por um lançamento (novo, editado ou excluído). Chamado pela tela de Lançamentos. */
export async function recalcularCobrancasDosImoveis({
  ownerId,
  imovelIds,
  competencia,
  usuarioId,
}: {
  ownerId: number;
  imovelIds: (number | null)[];
  competencia: string;
  usuarioId: number;
}): Promise<void> {
  const unicos = [...new Set(imovelIds.filter((id): id is number => id !== null))];
  for (const imovelId of unicos) {
    await recalcularCobrancaDoImovel({ ownerId, imovelId, competencia, usuarioId });
  }
}

/**
 * Recebido por locador na competência: total pago e a parte que é aluguel.
 * Aluguel pago = min(pago, aluguel da cobrança): assume que o pagamento cobre o aluguel antes de multa e seguro.
 * Só leitura, para o módulo de Repasses.
 */
export async function recebidoPorLocador(competencia: string): Promise<Map<number, { totalCentavos: number; aluguelCentavos: number }>> {
  const { data, error } = await obterClienteServidor()
    .from("monthly_entries")
    .select("owner_id, paid_cents, rent_cents")
    .eq("company_id", EMPRESA_ID)
    .eq("competence", competencia);
  if (error) throw new Error("Não foi possível carregar os recebimentos do mês.");
  const mapa = new Map<number, { totalCentavos: number; aluguelCentavos: number }>();
  for (const linha of data ?? []) {
    if (linha.owner_id == null) continue;
    const atual = mapa.get(linha.owner_id) ?? { totalCentavos: 0, aluguelCentavos: 0 };
    atual.totalCentavos += linha.paid_cents;
    atual.aluguelCentavos += Math.min(linha.paid_cents, linha.rent_cents);
    mapa.set(linha.owner_id, atual);
  }
  return mapa;
}

/** Contratos que já têm cobrança na competência (US-4.9 mostra e bloqueia). Só leitura. */
export async function contratosComCobrancaNaCompetencia(competencia: string): Promise<Set<number>> {
  const { data, error } = await obterClienteServidor()
    .from("monthly_entries")
    .select("contract_id")
    .eq("company_id", EMPRESA_ID)
    .eq("competence", competencia)
    .not("contract_id", "is", null);
  if (error) throw new Error("Não foi possível verificar as cobranças do mês.");
  return new Set((data ?? []).map((e) => e.contract_id as number));
}

/**
 * Inquilinos com saldo em aberto em competência anterior (US-4.9: "Inquilino em atraso").
 * Regra usada: alguma cobrança de mês anterior com pending_cents > 0.
 */
export async function inquilinosEmAtrasoAte(competencia: string): Promise<Set<number>> {
  const { data, error } = await obterClienteServidor()
    .from("monthly_entries")
    .select("tenant_id")
    .eq("company_id", EMPRESA_ID)
    .lt("competence", competencia)
    .gt("pending_cents", 0)
    .not("tenant_id", "is", null);
  if (error) throw new Error("Não foi possível verificar os atrasos.");
  return new Set((data ?? []).map((e) => e.tenant_id as number));
}

/** Cobranças de um locador na competência, para o Relatório mensal (US-5.1). Só leitura. */
export type CobrancaDoLocador = {
  id: number;
  contratoId: number;
  chargesCents: number;
  tenantId: number | null;
  propertyId: number | null;
  aluguelCentavos: number;
  pagoCentavos: number;
  pendenciaCentavos: number;
  multaCentavos: number;
  vencimento: string | null;
  dataPagamento: string | null;
  status: "paid" | "open" | "overdue" | "partial" | "cancelled";
};

export async function cobrancasDoLocadorNaCompetencia(ownerId: number, competencia: string): Promise<CobrancaDoLocador[]> {
  const { data, error } = await obterClienteServidor()
    .from("monthly_entries")
    .select("id, contract_id, tenant_id, property_id, rent_cents, charges_cents, paid_cents, pending_cents, fine_cents, due_date, payment_date, status")
    .eq("company_id", EMPRESA_ID)
    .eq("competence", competencia)
    .eq("owner_id", ownerId)
    .order("contract_id", { ascending: true });
  if (error) throw new Error("Não foi possível carregar as cobranças do locador.");
  return (data ?? []).map((c) => ({
    id: c.id,
    contratoId: c.contract_id as number,
    chargesCents: c.charges_cents,
    tenantId: c.tenant_id,
    propertyId: c.property_id,
    aluguelCentavos: c.rent_cents,
    pagoCentavos: c.paid_cents,
    pendenciaCentavos: c.pending_cents,
    multaCentavos: c.fine_cents,
    vencimento: c.due_date,
    dataPagamento: c.payment_date,
    status: c.status,
  }));
}

/** Lança o vencimento, a data de pagamento, o valor pago e o status de uma cobrança (dez/2026). Não cria nem apaga cobrança. */
export async function atualizarCobranca({
  id,
  vencimento,
  dataPagamento,
  pagoCentavos,
  statusEscolhido,
  usuarioId,
}: {
  id: number;
  vencimento: string;
  dataPagamento: string | null;
  pagoCentavos: number;
  statusEscolhido: StatusEscolhido;
  usuarioId: number;
}): Promise<{ status: string; pendingCents: number }> {
  const db = obterClienteServidor();
  const { data: atual, error } = await db
    .from("monthly_entries")
    .select("id, owner_id, competence, rent_cents, charges_cents, status")
    .eq("company_id", EMPRESA_ID)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Não foi possível carregar a cobrança.");
  if (!atual) throw new Error("Cobrança não encontrada.");
  if (atual.status === "cancelled") throw new Error("Cobrança cancelada não pode ser alterada.");
  await exigirRelatorioAberto(atual.owner_id as number, atual.competence);

  const resultado = calcularPagamento({
    aluguelCentavos: atual.rent_cents,
    chargesCents: atual.charges_cents,
    pagoCentavos,
    statusEscolhido,
    vencimento,
    dataPagamento,
  });
  if (!resultado.ok) throw new Error(resultado.erro);

  const { error: erroGravar } = await db
    .from("monthly_entries")
    .update({
      due_date: resultado.vencimento,
      paid_cents: resultado.pagoCentavos,
      pending_cents: resultado.pendingCents,
      payment_date: resultado.dataPagamento,
      status: resultado.status,
    })
    .eq("id", id);
  if (erroGravar) throw new Error("Não foi possível salvar a cobrança. Tente de novo.");

  const evento = {
    company_id: EMPRESA_ID,
    user_id: usuarioId,
    entity: "charge",
    entity_id: id,
    action: "charge.updated",
    metadata: JSON.stringify({ competencia: atual.competence, pagoCentavos, status: resultado.status, vencimento, dataPagamento }),
  };
  const primeira = await db.from("audit_events").insert(evento);
  if (primeira.error) {
    const segunda = await db.from("audit_events").insert(evento);
    if (segunda.error) throw new Error("A cobrança foi salva, mas não foi possível registrar na auditoria. Avise o dono do projeto.");
  }
  return { status: resultado.status, pendingCents: resultado.pendingCents };
}

/**
 * Leva o novo aluguel do contrato para as cobranças em aberto a partir da competência escolhida (regra do mês inteiro, sem retroativo).
 * Pula mês fechado e cobrança paga ou cancelada. Recalcula o saldo de cada cobrança alterada.
 */
export async function atualizarAluguelDasCobrancas({
  contratoId,
  competencia,
  aluguelCentavos,
  usuarioId,
}: {
  contratoId: number;
  competencia: string;
  aluguelCentavos: number;
  usuarioId: number;
}): Promise<void> {
  const db = obterClienteServidor();
  const { data: cobrancas, error } = await db
    .from("monthly_entries")
    .select("id, owner_id, property_id, competence")
    .eq("company_id", EMPRESA_ID)
    .eq("contract_id", contratoId)
    .gte("competence", competencia)
    .not("status", "in", "(paid,cancelled)");
  if (error) throw new Error("Não foi possível carregar as cobranças do contrato.");

  for (const c of cobrancas ?? []) {
    if (c.owner_id === null || c.property_id === null) continue;
    if (await buscarFechamentoAberto(c.owner_id, c.competence)) continue;
    const { error: erroAtualizar } = await db.from("monthly_entries").update({ rent_cents: aluguelCentavos }).eq("id", c.id);
    if (erroAtualizar) throw new Error("A alteração foi gravada, mas não foi possível atualizar a cobrança do mês. Avise o dono do projeto.");
    await recalcularCobrancaDoImovel({ ownerId: c.owner_id, imovelId: c.property_id, competencia: c.competence, usuarioId });
  }
}
