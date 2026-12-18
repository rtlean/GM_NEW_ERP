import "server-only";
import { obterClienteServidor } from "./supabase/server";
import { listarImoveisDoLocador } from "./imoveis";
import type { DadosLancamento } from "./lancamentos-regras";
import { descricaoSaldo } from "./cobrancas-saldo-regras";

// Lançamentos do locador (US-4.4). Tabela monthly_expense_items.
// Exclusão é lógica: preenche cancelled_at, sem apagar a linha. Toda consulta filtra company_id = 1.
// Não cobra aluguel, não calcula taxa e não mexe em cobrança do mês (fatia 4).

const EMPRESA_ID = 1;

/** credito: categoria de crédito (US-4.11), mostrada só quando o tipo é Crédito. */
export type CategoriaLancamento = { id: number; nome: string; credito: boolean };

export type LinhaLancamento = {
  id: number;
  descricao: string;
  valorCentavos: number;
  data: string;
  categoriaId: number;
  categoriaNome: string;
  imovelId: number | null;
  cobrarDe: "owner" | "tenant";
  observacao: string | null;
};

/** Contas de controle ativas, usadas como categoria do lançamento. */
export async function listarCategorias(): Promise<CategoriaLancamento[]> {
  const { data, error } = await obterClienteServidor()
    .from("controles_conta")
    .select("id, nome, tipo")
    .eq("company_id", EMPRESA_ID)
    .eq("ativo", true)
    .order("ordem_resumo", { ascending: true });
  if (error) throw new Error("Não foi possível carregar as categorias.");
  return (data ?? []).map((c) => ({ id: c.id, nome: c.nome, credito: c.tipo === "credito" }));
}

/** Lançamentos de um locador numa competência, do mais antigo para o mais recente. */
export async function listarLancamentos(ownerId: number, competencia: string): Promise<LinhaLancamento[]> {
  const db = obterClienteServidor();
  const { data, error } = await db
    .from("monthly_expense_items")
    .select("id, description, amount_cents, expense_date, control_account_id, property_id, charged_to, notes")
    .eq("company_id", EMPRESA_ID)
    .eq("owner_id", ownerId)
    .eq("competence", competencia)
    .is("cancelled_at", null)
    .order("expense_date", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw new Error("Não foi possível carregar os lançamentos.");

  const categorias = new Map((await listarCategorias()).map((c) => [c.id, c.nome]));
  return (data ?? []).map((l) => ({
    id: l.id,
    descricao: l.description,
    valorCentavos: l.amount_cents,
    data: l.expense_date,
    categoriaId: l.control_account_id,
    categoriaNome: categorias.get(l.control_account_id) ?? "Categoria removida",
    imovelId: l.property_id,
    cobrarDe: l.charged_to === "tenant" ? "tenant" : "owner",
    observacao: l.notes,
  }));
}

/** Confere que o imóvel escolhido é do próprio locador (não grava lançamento em imóvel de outro). */
async function imovelDoLocador(ownerId: number, imovelId: number | null): Promise<void> {
  if (imovelId === null) return;
  const imoveis = await listarImoveisDoLocador(ownerId);
  if (!imoveis.some((i) => i.id === imovelId)) throw new Error("O imóvel escolhido não pertence a este locador.");
}

export type EntradaGravar = {
  ownerId: number;
  competencia: string;
  dados: DadosLancamento;
  usuarioId: number;
  /** Quando informado, é uma edição do lançamento existente. */
  lancamentoId?: number;
};

/**
 * Cria ou edita um lançamento. Edição não muda competência nem apaga nada.
 * Devolve o id e o imóvel anterior (em edição), para a cobrança do locatário ser recalculada nos dois imóveis.
 */
export async function gravarLancamento({
  ownerId,
  competencia,
  dados,
  usuarioId,
  lancamentoId,
}: EntradaGravar): Promise<{ id: number; imovelAnteriorId: number | null }> {
  const db = obterClienteServidor();
  await imovelDoLocador(ownerId, dados.imovelId);

  let imovelAnteriorId: number | null = null;
  if (lancamentoId !== undefined) {
    const { data: anterior } = await db
      .from("monthly_expense_items")
      .select("property_id")
      .eq("company_id", EMPRESA_ID)
      .eq("owner_id", ownerId)
      .eq("competence", competencia)
      .eq("id", lancamentoId)
      .is("cancelled_at", null)
      .maybeSingle();
    imovelAnteriorId = anterior?.property_id ?? null;
  }

  const campos = {
    description: dados.descricao,
    amount_cents: dados.valorCentavos,
    expense_date: dados.data,
    control_account_id: dados.categoriaId,
    property_id: dados.imovelId,
    charged_to: dados.cobrarDe,
    notes: dados.observacao,
  };

  let id: number;
  if (lancamentoId === undefined) {
    const { data, error } = await db
      .from("monthly_expense_items")
      .insert({ ...campos, company_id: EMPRESA_ID, owner_id: ownerId, competence: competencia, created_by: usuarioId })
      .select("id")
      .single();
    if (error || !data) throw new Error("Não foi possível gravar o lançamento. Tente de novo.");
    id = data.id;
  } else {
    const { data, error } = await db
      .from("monthly_expense_items")
      .update(campos)
      .eq("company_id", EMPRESA_ID)
      .eq("owner_id", ownerId)
      .eq("competence", competencia)
      .eq("id", lancamentoId)
      .is("cancelled_at", null)
      .select("id")
      .maybeSingle();
    if (error) throw new Error("Não foi possível alterar o lançamento. Tente de novo.");
    if (!data) throw new Error("Lançamento não encontrado neste locador e competência.");
    id = data.id;
  }

  const evento = {
    company_id: EMPRESA_ID,
    user_id: usuarioId,
    entity: "expense",
    entity_id: id,
    action: lancamentoId !== undefined ? "expense.updated" : dados.valorCentavos < 0 ? "expense.credit_created" : "expense.created",
    metadata: JSON.stringify({ ownerId, competencia, valorCentavos: dados.valorCentavos, categoriaId: dados.categoriaId, imovelId: dados.imovelId }),
  };
  // Regra do projeto: não apagar registro de negócio. Se a auditoria falhar duas vezes, o lançamento fica gravado e o erro avisa.
  const primeira = await db.from("audit_events").insert(evento);
  if (primeira.error) {
    const segunda = await db.from("audit_events").insert(evento);
    if (segunda.error) {
      throw new Error(`O lançamento foi gravado (registro ${id}), mas não foi possível registrar na auditoria. Avise o dono do projeto.`);
    }
  }
  return { id, imovelAnteriorId };
}

/** Exclui de vez um lançamento. Não pode ser feito se já houver repasse liberado no mês. Grava auditoria com os dados apagados. Devolve o imóvel dele. */
export async function excluirLancamento(ownerId: number, competencia: string, lancamentoId: number, usuarioId: number): Promise<{ imovelId: number | null }> {
  const db = obterClienteServidor();
  const filtro = (q: any) => q.eq("company_id", EMPRESA_ID).eq("owner_id", ownerId).eq("competence", competencia).eq("id", lancamentoId); // eslint-disable-line @typescript-eslint/no-explicit-any
  const { data: linha, error: erroLeitura } = await filtro(db.from("monthly_expense_items").select("*")).maybeSingle();
  if (erroLeitura) throw new Error("Não foi possível carregar o lançamento. Tente de novo.");
  if (!linha) throw new Error("Lançamento não encontrado.");

  const { count, error: erroRepasse } = await db.from("owner_repasses").select("id", { count: "exact", head: true }).eq("company_id", EMPRESA_ID).eq("owner_id", ownerId).eq("competence", competencia).is("cancelled_at", null);
  if (erroRepasse) throw new Error("Não foi possível verificar os repasses. Nada foi apagado.");
  if ((count ?? 0) > 0) throw new Error("Já há repasse liberado neste mês. O lançamento não pode ser excluído.");

  const { error } = await filtro(db.from("monthly_expense_items").delete());
  if (error) throw new Error("Não foi possível excluir o lançamento. Tente de novo.");

  const evento = {
    company_id: EMPRESA_ID,
    user_id: usuarioId,
    entity: "expense",
    entity_id: lancamentoId,
    action: "expense.deleted",
    metadata: JSON.stringify({ ownerId, competencia, dados: linha }),
  };
  const primeira = await db.from("audit_events").insert(evento);
  if (primeira.error) {
    const segunda = await db.from("audit_events").insert(evento);
    if (segunda.error) {
      throw new Error(`O lançamento foi excluído (registro ${lancamentoId}), mas não foi possível registrar na auditoria. Avise o dono do projeto.`);
    }
  }
  return { imovelId: linha.property_id as number | null };
}

/** Débitos e créditos cobrados do locatário, por locador e imóvel, na competência. Créditos sem sinal (valor positivo). Só leitura. */
export async function itensDeLocatariosNaCompetencia(competencia: string): Promise<Map<string, { debitosCentavos: number; creditosCentavos: number }>> {
  const { data, error } = await obterClienteServidor()
    .from("monthly_expense_items")
    .select("owner_id, property_id, amount_cents")
    .eq("company_id", EMPRESA_ID)
    .eq("competence", competencia)
    .eq("charged_to", "tenant")
    .is("cancelled_at", null);
  if (error) throw new Error("Não foi possível carregar os lançamentos do locatário.");
  const mapa = new Map<string, { debitosCentavos: number; creditosCentavos: number }>();
  for (const l of data ?? []) {
    if (l.property_id == null) continue;
    const chave = chaveOwnerImovel(l.owner_id, l.property_id);
    const atual = mapa.get(chave) ?? { debitosCentavos: 0, creditosCentavos: 0 };
    if (l.amount_cents >= 0) atual.debitosCentavos += l.amount_cents;
    else atual.creditosCentavos += -l.amount_cents;
    mapa.set(chave, atual);
  }
  return mapa;
}

export function chaveOwnerImovel(ownerId: number, imovelId: number): string {
  return `${ownerId}|${imovelId}`;
}

/**
 * Grava, atualiza ou cancela o saldo a favor que sobrou de uma cobrança, como crédito do locatário no mês seguinte.
 * Usa a categoria "Outras". Devolve true se mudou algo, para quem chamou recalcular o mês seguinte.
 */
export async function gravarSaldoAutomatico({
  ownerId,
  imovelId,
  competenciaOrigem,
  competenciaDestino,
  valorCentavos,
  usuarioId,
}: {
  ownerId: number;
  imovelId: number;
  competenciaOrigem: string;
  competenciaDestino: string;
  valorCentavos: number;
  usuarioId: number;
}): Promise<boolean> {
  const db = obterClienteServidor();
  const descricao = descricaoSaldo(competenciaOrigem);
  const { data: existente, error } = await db
    .from("monthly_expense_items")
    .select("id, amount_cents")
    .eq("company_id", EMPRESA_ID)
    .eq("owner_id", ownerId)
    .eq("property_id", imovelId)
    .eq("competence", competenciaDestino)
    .eq("charged_to", "tenant")
    .eq("description", descricao)
    .is("cancelled_at", null)
    .maybeSingle();
  if (error) throw new Error("Não foi possível verificar o saldo do mês seguinte.");

  const valorNegativo = -valorCentavos;
  if (valorCentavos <= 0) {
    if (!existente) return false;
    const { error: erroCancelar } = await db.from("monthly_expense_items").update({ cancelled_at: new Date().toISOString() }).eq("id", existente.id);
    if (erroCancelar) throw new Error("Não foi possível cancelar o saldo do mês seguinte.");
    return true;
  }
  if (existente) {
    if (existente.amount_cents === valorNegativo) return false;
    const { error: erroAtualizar } = await db.from("monthly_expense_items").update({ amount_cents: valorNegativo }).eq("id", existente.id);
    if (erroAtualizar) throw new Error("Não foi possível atualizar o saldo do mês seguinte.");
    return true;
  }

  const categoria = (await listarCategorias()).find((c) => c.nome === "Outras");
  if (!categoria) throw new Error("Categoria 'Outras' não encontrada. Avise o dono do projeto.");
  const { data: criado, error: erroCriar } = await db
    .from("monthly_expense_items")
    .insert({
      company_id: EMPRESA_ID,
      owner_id: ownerId,
      property_id: imovelId,
      competence: competenciaDestino,
      control_account_id: categoria.id,
      description: descricao,
      amount_cents: valorNegativo,
      expense_date: `${competenciaDestino}-01`,
      charged_to: "tenant",
      notes: "Gerado automaticamente pelo crédito excedente da cobrança anterior.",
      created_by: usuarioId,
    })
    .select("id")
    .single();
  if (erroCriar || !criado) throw new Error("Não foi possível gravar o saldo do mês seguinte.");

  const evento = {
    company_id: EMPRESA_ID,
    user_id: usuarioId,
    entity: "expense",
    entity_id: criado.id,
    action: "expense.balance_created",
    metadata: JSON.stringify({ ownerId, imovelId, competenciaOrigem, competenciaDestino, valorCentavos }),
  };
  const primeira = await db.from("audit_events").insert(evento);
  if (primeira.error) {
    const segunda = await db.from("audit_events").insert(evento);
    if (segunda.error) throw new Error("O saldo foi gravado, mas não foi possível registrar na auditoria. Avise o dono do projeto.");
  }
  return true;
}

/** Quantidade de lançamentos de cada locador na competência, numa consulta só (para a lista de locadores). */
export async function contarLancamentosPorLocador(competencia: string): Promise<Map<number, number>> {
  const { data, error } = await obterClienteServidor()
    .from("monthly_expense_items")
    .select("owner_id")
    .eq("company_id", EMPRESA_ID)
    .eq("competence", competencia)
    .is("cancelled_at", null);
  if (error) throw new Error("Não foi possível contar os lançamentos.");
  const mapa = new Map<number, number>();
  for (const l of data ?? []) mapa.set(l.owner_id, (mapa.get(l.owner_id) ?? 0) + 1);
  return mapa;
}

/** Despesas que o locador paga (charged_to = owner) por locador na competência. Só leitura, para Repasses. */
export async function despesasCobraDoLocadorPorLocador(competencia: string): Promise<Map<number, number>> {
  const { data, error } = await obterClienteServidor()
    .from("monthly_expense_items")
    .select("owner_id, amount_cents")
    .eq("company_id", EMPRESA_ID)
    .eq("competence", competencia)
    .eq("charged_to", "owner")
    .is("cancelled_at", null);
  if (error) throw new Error("Não foi possível carregar as despesas do mês.");
  const mapa = new Map<number, number>();
  for (const linha of data ?? []) {
    if (linha.owner_id == null) continue;
    mapa.set(linha.owner_id, (mapa.get(linha.owner_id) ?? 0) + linha.amount_cents);
  }
  return mapa;
}
