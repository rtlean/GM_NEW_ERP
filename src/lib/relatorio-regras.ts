// Regras puras do Relatório mensal (US-5.1). Valores em centavos. Sem banco.
// Decisões do dono (20/11/2026): taxa padrão 10%, editável por locador (Locatelli fica em 0%, acordo com o locador);
// pagamento abate primeiro o aluguel; "Valor boleto" = aluguel + multa.
import { calcularRepasse } from "./repasses-regras";

export type StatusCobranca = "paid" | "open" | "overdue" | "partial" | "cancelled" | "vacant";

export function rotuloStatus(status: StatusCobranca): string {
  const rotulos: Record<StatusCobranca, string> = { paid: "Pago", open: "Em aberto", overdue: "Atrasado", partial: "Parcial", cancelled: "Cancelado", vacant: "Imóvel Desocupado" };
  return rotulos[status];
}

/** Aluguel pago: o pagamento abate primeiro o aluguel (regra de 20/11/2026). */
export function aluguelPago(pagoCentavos: number, aluguelCentavos: number): number {
  return Math.min(pagoCentavos, aluguelCentavos);
}

/** Taxa de uma linha, com a mesma conta do Repasse (sobre o aluguel pago). */
export function taxaDaLinha(pagoAluguelCentavos: number, taxaBps: number): number {
  return calcularRepasse({ recebidoCentavos: 0, aluguelPagoCentavos: pagoAluguelCentavos, taxaBps, despesasCentavos: 0 }).taxaCentavos;
}

/** Imóveis que ficam fora do relatório: só têm contratos desmarcados (imóvel com algum contrato marcado continua). */
export function imoveisForaDoRelatorio(contratos: { propertyId: number | null; incluidoNoRelatorio: boolean }[]): Set<number> {
  const dentro = new Set(contratos.filter((c) => c.incluidoNoRelatorio).map((c) => c.propertyId));
  return new Set(contratos.filter((c) => !c.incluidoNoRelatorio && c.propertyId !== null && !dentro.has(c.propertyId)).map((c) => c.propertyId as number));
}

export type CategoriaDespesa = "pintura" | "agua" | "luz" | "limpeza" | "seguro" | "outra";

/** Classifica a conta de controle pelo nome (sem acento e sem maiúscula). Seguro não tem coluna própria ainda. */
export function classificarCategoria(nome: string): CategoriaDespesa {
  const n = nome.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (n.includes("pintura")) return "pintura";
  if (n.includes("agua")) return "agua";
  if (n.includes("luz") || n.includes("energia")) return "luz";
  if (n.includes("limpeza") || n.includes("condominio")) return "limpeza";
  if (n.includes("seguro")) return "seguro";
  return "outra";
}

export type DespesaRelatorio = { categoria: CategoriaDespesa; valorCentavos: number; imovelId: number | null; cobrarDe: "owner" | "tenant" };

export type CobrancaRelatorio = {
  contratoId: number;
  locatario: string;
  /** CPF ou CNPJ do locatário, como cadastrado. */
  locatarioDocumento?: string | null;
  imovel: string;
  imovelId: number;
  aluguelCentavos: number;
  pagoCentavos: number;
  pendenciaCentavos: number;
  multaCentavos: number;
  vencimento: string | null;
  dataPagamento: string | null;
  status: StatusCobranca;
};

export type LinhaLocatario = {
  numero: number;
  locatario: string;
  locatarioDocumento: string | null;
  imovel: string;
  aluguelCentavos: number;
  vencimento: string | null;
  status: StatusCobranca;
  /** Seguro do imóvel e seguro fiança: zerados até o módulo de Seguros existir. */
  seguroImovelCentavos: number;
  seguroFiancaCentavos: number;
  pinturaCentavos: number;
  pendenciaCentavos: number;
  dataPagamento: string | null;
  taxaCentavos: number;
  /** Taxa aplicada na linha (US-4.10). Ausente nos relatórios fechados antes dela. */
  taxaBps?: number;
  pagoAluguelCentavos: number;
  valorTotalCentavos: number;
  totalCentavos: number;
  boletoCentavos: number;
};

/** Uma linha do quadro de locatários. TOTAL = valor pago menos a taxa da linha. */
export function montarLinhaLocatario(c: CobrancaRelatorio, numero: number, taxaBps: number, despesas: DespesaRelatorio[]): LinhaLocatario {
  const pagoAluguel = aluguelPago(c.pagoCentavos, c.aluguelCentavos);
  const taxa = taxaDaLinha(pagoAluguel, taxaBps);
  const pinturaDoImovel = despesas
    .filter((d) => d.imovelId === c.imovelId && d.cobrarDe === "tenant" && d.categoria === "pintura")
    .reduce((soma, d) => soma + d.valorCentavos, 0);
  return {
    numero,
    locatario: c.locatario,
    locatarioDocumento: c.locatarioDocumento ?? null,
    imovel: c.imovel,
    aluguelCentavos: c.aluguelCentavos,
    vencimento: c.vencimento,
    status: c.status,
    seguroImovelCentavos: 0,
    seguroFiancaCentavos: 0,
    pinturaCentavos: pinturaDoImovel,
    pendenciaCentavos: c.pendenciaCentavos,
    dataPagamento: c.dataPagamento,
    taxaCentavos: taxa,
    taxaBps,
    pagoAluguelCentavos: pagoAluguel,
    valorTotalCentavos: c.pagoCentavos,
    totalCentavos: c.pagoCentavos - taxa,
    boletoCentavos: c.aluguelCentavos + c.multaCentavos,
  };
}

/** Rateio de água, luz e limpeza cobrados do inquilino, por imóvel. */
export type LinhaRateio = { numero: number; inquilino: string; inquilinoDocumento: string | null; aluguelCentavos: number; aguaCentavos: number; luzCentavos: number; limpezaCentavos: number; outrasCentavos: number; valorPagoCentavos: number; totalCentavos: number };

/** CPF (11 dígitos) ou CNPJ (14 dígitos) com máscara; outro valor sai como foi cadastrado; vazio vira traço. */
export function formatarDocumento(documento: string | null | undefined): string {
  const original = (documento ?? "").trim();
  if (!original) return "—";
  const digitos = original.replace(/\D/g, "");
  if (digitos.length === 11) return digitos.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  if (digitos.length === 14) return digitos.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  return original;
}

export function montarRateio(c: CobrancaRelatorio, numero: number, despesas: DespesaRelatorio[]): LinhaRateio {
  const soma = (cat: CategoriaDespesa) =>
    despesas.filter((d) => d.imovelId === c.imovelId && d.cobrarDe === "tenant" && d.categoria === cat).reduce((s, d) => s + d.valorCentavos, 0);
  const aguaCentavos = soma("agua");
  const luzCentavos = soma("luz");
  const limpezaCentavos = soma("limpeza");
  const outrasCentavos = despesas
    .filter((d) => d.imovelId === c.imovelId && d.cobrarDe === "tenant" && (d.categoria === "outra" || d.categoria === "seguro"))
    .reduce((s, d) => s + d.valorCentavos, 0);
  // Pagamento abate primeiro o aluguel: o que sobra é o que foi pago para o rateio.
  const valorPagoCentavos = Math.max(0, c.pagoCentavos - c.aluguelCentavos);
  return {
    numero,
    inquilino: c.locatario,
    inquilinoDocumento: c.locatarioDocumento ?? null,
    aluguelCentavos: c.aluguelCentavos,
    aguaCentavos,
    luzCentavos,
    limpezaCentavos,
    outrasCentavos,
    valorPagoCentavos,
    totalCentavos: c.aluguelCentavos + aguaCentavos + luzCentavos + limpezaCentavos + outrasCentavos,
  };
}

export type ResumoRelatorio = {
  totalInquilinos: number;
  adimplentes: number;
  comPendencias: number;
  totalPrevisto: number;
  totalRecebido: number;
  totalPendente: number;
  totalBoleto: number;
  totalTaxas: number;
  totalDespesasDoLocador: number;
  /** Créditos do locador lançados na competência (US-4.11). Ausente nos relatórios fechados antes dela. */
  totalCreditosDoLocador?: number;
  /** Aluguel pago + pintura + água, luz, limpeza, multas e créditos do locador. É a base do repasse. */
  totalArrecadado: number;
  totalPagoAluguel: number;
  totalAPagar: number;
};

/** Totais do locador. O repasse parte do total arrecadado; a taxa incide só sobre o aluguel pago. */
export function resumoRelatorio(linhas: LinhaLocatario[], rateio: LinhaRateio[], despesasDoLocador: number, creditosDoLocador = 0): ResumoRelatorio {
  const previsto = linhas.reduce((s, l) => s + l.aluguelCentavos, 0);
  const recebido = linhas.reduce((s, l) => s + l.valorTotalCentavos, 0);
  const pagoAluguel = linhas.reduce((s, l) => s + l.pagoAluguelCentavos, 0);
  const pintura = linhas.reduce((s, l) => s + l.pinturaCentavos, 0);
  const multas = linhas.reduce((s, l) => s + (l.boletoCentavos - l.aluguelCentavos), 0);
  const rateioCobrado = rateio.reduce((s, x) => s + x.aguaCentavos + x.luzCentavos + x.limpezaCentavos, 0);
  const arrecadado = pagoAluguel + pintura + rateioCobrado + multas + creditosDoLocador;
  // Taxa total = soma das taxas mostradas nas linhas (cada linha arredonda ao centavo), para o PDF fechar sem diferença de centavo.
  const taxas = linhas.reduce((s, l) => s + l.taxaCentavos, 0);
  return {
    totalInquilinos: linhas.length,
    adimplentes: linhas.filter((l) => l.status === "paid").length,
    comPendencias: linhas.filter((l) => l.pendenciaCentavos > 0).length,
    totalPrevisto: previsto,
    totalRecebido: recebido,
    totalPendente: linhas.reduce((s, l) => s + l.pendenciaCentavos, 0),
    totalBoleto: linhas.reduce((s, l) => s + l.boletoCentavos, 0),
    totalTaxas: taxas,
    totalDespesasDoLocador: despesasDoLocador,
    totalCreditosDoLocador: creditosDoLocador,
    totalArrecadado: arrecadado,
    totalPagoAluguel: pagoAluguel,
    totalAPagar: arrecadado - taxas - despesasDoLocador,
  };
}

/** Competências anteriores à informada, do mais antigo ao mais recente, sem incluir a própria (ex.: 2026-11, 3 → 2026-08, 09, 10). */
export function competenciasAnteriores(competencia: string, quantidade: number): string[] {
  const [ano, mes] = competencia.split("-").map(Number);
  const saida: string[] = [];
  for (let i = quantidade; i >= 1; i--) {
    const total = ano * 12 + (mes - 1) - i;
    const a = Math.floor(total / 12);
    const m = (total % 12) + 1;
    saida.push(`${a}-${String(m).padStart(2, "0")}`);
  }
  return saida;
}

/** Variação percentual (inteiro em centésimos de ponto, ex.: -1770 = -17,70%). Null quando não há base de comparação. */
export function variacaoBps(atualCentavos: number, anteriorCentavos: number): number | null {
  if (anteriorCentavos <= 0) return null;
  return Math.round(((atualCentavos - anteriorCentavos) * 10000) / anteriorCentavos);
}

/** Taxa em basis points (0 a 10000) de dois números em centavos. Null quando o denominador é zero. */
export function razaoBps(parte: number, todo: number): number | null {
  if (todo <= 0) return null;
  return Math.round((parte * 10000) / todo);
}

/** Texto do campo CIDADE: "Colatina / ES". Vazio quando o cadastro não tem cidade. */
export function cidadeComUf(cidade: string | null, uf: string | null): string {
  if (!cidade) return "";
  return uf ? `${cidade} / ${uf}` : cidade;
}

/** Só o administrador marca ou desmarca o relatório como conferido (US-5.3). */
export function podeMarcarConferencia(perfil: { role: "admin" | "user" } | null): boolean {
  return perfil?.role === "admin";
}

/** Data e hora de um momento no fuso de São Paulo, ex.: "21/11/2026 14:20". */
export function dataHoraTexto(iso: string): string {
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(iso));
  const v = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "";
  return `${v("day")}/${v("month")}/${v("year")} ${v("hour")}:${v("minute")}`;
}


export type ContratoDoRelatorio = { id: number; tenantId: number | null; propertyId: number | null; aluguelCentavos: number };

/**
 * Acrescenta ao relatório o contrato ativo de imóvel do locador que ainda não tem cobrança no mês.
 * Assim o locatário aparece com o aluguel do contrato, mesmo sem cobrança gerada. Sem pagamento e sem pendência.
 */
export function completarCobrancasComContratos<C extends { contratoId: number }>(
  cobrancas: C[],
  contratos: ContratoDoRelatorio[],
  idsImoveisDoLocador: Set<number>,
): (C | { id: 0; chargesCents: 0; contratoId: number; tenantId: number | null; propertyId: number | null; aluguelCentavos: number; pagoCentavos: number; pendenciaCentavos: number; multaCentavos: number; vencimento: null; dataPagamento: null; status: "open" })[] {
  const comCobranca = new Set(cobrancas.map((c) => c.contratoId));
  const semCobranca = contratos
    .filter((c) => c.propertyId !== null && idsImoveisDoLocador.has(c.propertyId) && !comCobranca.has(c.id))
    .map((c) => ({
      // Sem cobrança gerada: id 0 e encargos 0 (a tela de Cobranças não edita esta linha).
      id: 0 as const,
      chargesCents: 0 as const,
      contratoId: c.id,
      tenantId: c.tenantId,
      propertyId: c.propertyId,
      aluguelCentavos: c.aluguelCentavos,
      pagoCentavos: 0,
      pendenciaCentavos: 0,
      multaCentavos: 0,
      vencimento: null as null,
      dataPagamento: null as null,
      status: "open" as const,
    }));
  return [...cobrancas, ...semCobranca];
}

/** Reabrir relatório fechado é só do administrador (dez/2026). */
export function podeReabrirRelatorio(perfil: { role: "admin" | "user" } | null): boolean {
  return perfil?.role === "admin";
}
