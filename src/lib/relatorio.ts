import "server-only";
import { buscarLocadorParaEdicao } from "./locadores-cadastro";
import { cobrancasDoLocadorNaCompetencia } from "./cobrancas";
import { listarContatosDeLocatarios } from "./locatarios";
import { imoveisPorIds, listarImoveisDoLocador } from "./imoveis";
import { listarContratosAtivosNaCompetencia, taxaPorContrato } from "./contratos";
import { listarLancamentos } from "./lancamentos";
import { obterClienteServidor } from "./supabase/server";
import { buscarFechamentoAberto } from "./fechamento-guarda";
import { buscarObservacoes } from "./observacoes";
import { listarLocadoresParaPainel } from "./locadores";
import { buscarConferencia, type ConferenciaRelatorio } from "./relatorio-conferencia";
import { TAXA_PADRAO_BPS } from "./repasses-regras";
import {
  classificarCategoria,
  imoveisForaDoRelatorio,
  completarCobrancasComContratos,
  competenciasAnteriores,
  montarLinhaLocatario,
  montarRateio,
  razaoBps,
  resumoRelatorio,
  variacaoBps,
  type CobrancaRelatorio,
  type DespesaRelatorio,
  type LinhaLocatario,
  type LinhaRateio,
  type ResumoRelatorio,
} from "./relatorio-regras";

// Relatório mensal por locador (US-5.1 e 5.2). Só leitura: nada é gravado. Toda consulta filtra company_id = 1.
// Os números são os mesmos da tela de Repasses (mesma conta de taxa e despesas).

export type MesDesempenho = { competencia: string; previsto: number | null; recebido: number | null };

export type DesempenhoLocador = {
  /** Últimos seis meses até a competência, do mais antigo ao mais recente. Mês sem cobrança fica com null. */
  meses: MesDesempenho[];
  /** Variação do total recebido em relação ao mês anterior, em basis points. Null sem base de comparação. */
  variacaoMesAnteriorBps: number | null;
  locatariosAtivos: number;
  imoveisTotal: number;
  imoveisOcupados: number;
  /** Ocupação em basis points. Null sem imóveis. */
  ocupacaoBps: number | null;
  /** Índice de recebimento (recebido ÷ previsto) em basis points. */
  indiceRecebimentoBps: number | null;
};

export type RelatorioLocador = {
  locador: { nome: string; cidade: string | null; uf: string | null; documento: string | null; banco: string | null; agencia: string | null; conta: string | null; pix: string | null };
  competencia: string;
  linhas: LinhaLocatario[];
  rateio: LinhaRateio[];
  pendencias: LinhaLocatario[];
  despesasDoLocador: { descricao: string; data: string; valorCentavos: number }[];
  /** US-4.11. Ausente nos relatórios fechados antes dela. */
  creditosDoLocador?: { descricao: string; data: string; valorCentavos: number }[];
  resumo: ResumoRelatorio;
  taxaBps: number;
  /** Data em que o repasse foi liberado, se já foi. */
  repasseLiberadoEm: string | null;
  desempenho: DesempenhoLocador;
  /** Conferência da competência (US-5.3). Sem registro: não conferido. */
  conferencia: ConferenciaRelatorio;
  /** Fechado: data do fechamento. Aberto: null. Quando fechado, os números vêm da foto gravada. */
  fechamento: { fechadoEm: string } | null;
  /** Observações manuais do mês (vazio quando não há). Fica na foto ao fechar. */
  observacoes: string;
};

/** Todos os locadores, para o relatório: quem não tem movimento aparece e mostra a folha zerada. */
export async function listarLocadoresDoRelatorio(): Promise<{ id: number; nome: string }[]> {
  const locadores = await listarLocadoresParaPainel();
  return locadores.map((l) => ({ id: l.id, nome: l.nome })).sort((a, b) => a.nome.localeCompare(b.nome));
}

type MesCalculado = {
  linhas: LinhaLocatario[];
  rateio: LinhaRateio[];
  despesasDoLocador: { descricao: string; data: string; valorCentavos: number }[];
  creditosDoLocador: { descricao: string; data: string; valorCentavos: number }[];
  totalDespesasDoLocador: number;
  resumo: ResumoRelatorio;
  cobrancas: Awaited<ReturnType<typeof cobrancasDoLocadorNaCompetencia>>;
  tenantIds: number[];
};

/** Monta as linhas de um mês do locador. Usado pela folha e pelo desempenho dos meses anteriores. */
async function calcularMes(ownerId: number, competencia: string, taxaBps: number): Promise<MesCalculado> {
  const [cobrancasGeradas, lancamentos, contratos, imoveisDoLocador] = await Promise.all([
    cobrancasDoLocadorNaCompetencia(ownerId, competencia),
    listarLancamentos(ownerId, competencia),
    listarContratosAtivosNaCompetencia(competencia),
    listarImoveisDoLocador(ownerId),
  ]);
  // Contrato desmarcado sai do relatório (e do repasse): sem cobrança, sem despesa de locatário do imóvel.
  const contratosDentro = contratos.filter((c) => c.incluidoNoRelatorio);
  const contratosForaIds = new Set(contratos.filter((c) => !c.incluidoNoRelatorio).map((c) => c.id));
  const imoveisFora = imoveisForaDoRelatorio(contratos);
  // Todo locatário ativo do locador aparece, com ou sem cobrança gerada no mês.
  const cobrancas = completarCobrancasComContratos(
    cobrancasGeradas.filter((c) => !contratosForaIds.has(c.contratoId)),
    contratosDentro,
    new Set(imoveisDoLocador.map((i) => i.id)),
  );
  const tenantIds = [...new Set(cobrancas.map((c) => c.tenantId).filter((id): id is number => id !== null))];
  const propertyIds = [...new Set(cobrancas.map((c) => c.propertyId).filter((id): id is number => id !== null))];
  const [inquilinos, imoveis, taxasDosContratos] = await Promise.all([
    listarContatosDeLocatarios(tenantIds),
    imoveisPorIds(propertyIds),
    taxaPorContrato([...new Set(cobrancas.map((c) => c.contratoId))]),
  ]);

  // Despesas: cobradas do inquilino entram no rateio e nas colunas do quadro; as do locador descontam o repasse.
  const despesas: DespesaRelatorio[] = lancamentos.filter((l) => l.cobrarDe === "owner" || l.imovelId === null || !imoveisFora.has(l.imovelId)).map((l) => ({
    categoria: classificarCategoria(l.categoriaNome),
    valorCentavos: l.valorCentavos,
    imovelId: l.imovelId,
    cobrarDe: l.cobrarDe,
  }));
  // US-4.11: crédito do locador (valor negativo no banco) sai das despesas e soma no total arrecadado.
  const doLocador = lancamentos.filter((l) => l.cobrarDe === "owner");
  const despesasDoLocador = doLocador.filter((l) => l.valorCentavos > 0).map((l) => ({ descricao: l.descricao, data: l.data, valorCentavos: l.valorCentavos }));
  const creditosDoLocador = doLocador.filter((l) => l.valorCentavos < 0).map((l) => ({ descricao: l.descricao, data: l.data, valorCentavos: -l.valorCentavos }));
  const totalDespesasDoLocador = despesasDoLocador.reduce((s, d) => s + d.valorCentavos, 0);
  const totalCreditosDoLocador = creditosDoLocador.reduce((s, d) => s + d.valorCentavos, 0);

  const coberturas: CobrancaRelatorio[] = cobrancas.map((c) => {
    const imovel = c.propertyId !== null ? imoveis.get(c.propertyId) : undefined;
    return {
      contratoId: c.contratoId,
      locatario: c.tenantId !== null ? inquilinos.get(c.tenantId)?.nome ?? `Inquilino ${c.tenantId}` : "—",
      locatarioDocumento: c.tenantId !== null ? inquilinos.get(c.tenantId)?.documento ?? null : null,
      imovel: imovel ? `${imovel.codigo}${imovel.tipo ? ` · ${imovel.tipo}` : ""}` : "—",
      imovelId: c.propertyId ?? 0,
      aluguelCentavos: c.aluguelCentavos,
      pagoCentavos: c.pagoCentavos,
      pendenciaCentavos: c.pendenciaCentavos,
      multaCentavos: c.multaCentavos,
      vencimento: c.vencimento,
      dataPagamento: c.dataPagamento,
      status: c.status,
    };
  });

  // US-4.10: taxa própria do contrato (0 = não cobra); vazia segue a do locador.
  const linhas = coberturas.map((c, i) => montarLinhaLocatario(c, i + 1, taxasDosContratos.get(c.contratoId) ?? taxaBps, despesas));
  const rateio = coberturas.map((c, i) => montarRateio(c, i + 1, despesas));
  return {
    linhas,
    rateio,
    despesasDoLocador,
    creditosDoLocador,
    totalDespesasDoLocador,
    resumo: resumoRelatorio(linhas, rateio, totalDespesasDoLocador, totalCreditosDoLocador),
    cobrancas,
    tenantIds,
  };
}

/** Seis meses de receita e os números de ocupação do locador, para a página de Desempenho. */
async function calcularDesempenho(ownerId: number, competencia: string, taxaBps: number, mesAtual: MesCalculado): Promise<DesempenhoLocador> {
  const anteriores = competenciasAnteriores(competencia, 5);
  const [mesesAnteriores, imoveis, contratosAtivos] = await Promise.all([
    Promise.all(anteriores.map((c) => calcularMes(ownerId, c, taxaBps))),
    listarImoveisDoLocador(ownerId),
    listarContratosAtivosNaCompetencia(competencia),
  ]);

  const meses: MesDesempenho[] = [
    ...anteriores.map((c, i) => ({
      competencia: c,
      previsto: mesesAnteriores[i].cobrancas.length ? mesesAnteriores[i].resumo.totalPrevisto : null,
      recebido: mesesAnteriores[i].cobrancas.length ? mesesAnteriores[i].resumo.totalRecebido : null,
    })),
    {
      competencia,
      previsto: mesAtual.cobrancas.length ? mesAtual.resumo.totalPrevisto : null,
      recebido: mesAtual.cobrancas.length ? mesAtual.resumo.totalRecebido : null,
    },
  ];

  const anterior = mesesAnteriores[mesesAnteriores.length - 1];
  const idsDoLocador = new Set(imoveis.map((i) => i.id));
  const ocupados = new Set(
    contratosAtivos.filter((c) => c.propertyId !== null && idsDoLocador.has(c.propertyId)).map((c) => c.propertyId as number),
  );

  return {
    meses,
    variacaoMesAnteriorBps: anterior.cobrancas.length ? variacaoBps(mesAtual.resumo.totalRecebido, anterior.resumo.totalRecebido) : null,
    locatariosAtivos: mesAtual.tenantIds.length,
    imoveisTotal: imoveis.length,
    imoveisOcupados: ocupados.size,
    ocupacaoBps: razaoBps(ocupados.size, imoveis.length),
    indiceRecebimentoBps: razaoBps(mesAtual.resumo.totalRecebido, mesAtual.resumo.totalPrevisto),
  };
}

/** Relatório do locador. Se o mês estiver fechado, devolve a foto gravada no fechamento (conferência sempre ao vivo). */
export async function montarRelatorio(ownerId: number, competencia: string): Promise<RelatorioLocador | null> {
  const fechado = await buscarFechamentoAberto(ownerId, competencia);
  if (!fechado) return montarRelatorioAoVivo(ownerId, competencia);
  const foto = fechado.snapshot as RelatorioLocador;
  return { ...foto, observacoes: foto.observacoes ?? "", fechamento: { fechadoEm: fechado.fechadoEm }, conferencia: await buscarConferencia(ownerId, competencia) };
}

/** Data do repasse já liberado na competência, ou null. */
async function buscarRepasseLiberado(ownerId: number, competencia: string): Promise<string | null> {
  const { data, error } = await obterClienteServidor()
    .from("owner_repasses")
    .select("repass_date")
    .eq("company_id", 1)
    .eq("owner_id", ownerId)
    .eq("competence", competencia)
    .is("cancelled_at", null)
    .order("repass_date", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("Não foi possível carregar os repasses.");
  return data?.repass_date ?? null;
}

/** Só o resumo de um mês do locador, para o repasse. Sem histórico nem desempenho (é o que a tela de Repasses precisa). */
export async function resumoRepasseLocador(ownerId: number, competencia: string, taxaBps: number): Promise<ResumoRelatorio> {
  return (await calcularMes(ownerId, competencia, taxaBps)).resumo;
}

/** Relatório calculado com os dados atuais. Usado para mostrar o mês aberto e para gravar o fechamento. */
export async function montarRelatorioAoVivo(ownerId: number, competencia: string): Promise<RelatorioLocador | null> {
  const [locador, liberado] = await Promise.all([buscarLocadorParaEdicao(ownerId), buscarRepasseLiberado(ownerId, competencia)]);
  if (!locador) return null;

  const taxaBps = locador.admin_fee_percent_basis_points ?? TAXA_PADRAO_BPS;
  const [mes, observacoes, conferencia] = await Promise.all([
    calcularMes(ownerId, competencia, taxaBps),
    buscarObservacoes(ownerId, competencia),
    buscarConferencia(ownerId, competencia),
  ]);
  const desempenho = await calcularDesempenho(ownerId, competencia, taxaBps, mes);

  return {
    locador: {
      nome: locador.full_name,
      cidade: locador.city,
      uf: locador.state,
      documento: locador.document || null,
      banco: locador.bank_name,
      agencia: locador.bank_agency,
      conta: locador.bank_account ? `${locador.bank_account}${locador.bank_account_digit ? `-${locador.bank_account_digit}` : ""}` : null,
      pix: locador.pix_key,
    },
    competencia,
    linhas: mes.linhas,
    rateio: mes.rateio,
    pendencias: mes.linhas.filter((l) => l.pendenciaCentavos > 0),
    despesasDoLocador: mes.despesasDoLocador,
    creditosDoLocador: mes.creditosDoLocador,
    resumo: mes.resumo,
    taxaBps,
    repasseLiberadoEm: liberado,
    desempenho,
    conferencia,
    fechamento: null,
    observacoes,
  };
}
