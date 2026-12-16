// Regras puras do lançamento manual de cobrança (dez/2026). Sem banco. Valores em centavos. Data AAAA-MM-DD.
// Total da cobrança = aluguel + encargos (charges_cents). Pendência = total − pago, nunca negativa.
// Decisões do dono (14/12/2026): pago vem com o total e pode ser reduzido; reduzido vira "Parcial" sozinho; vencimento livre.

export type StatusEscolhido = "open" | "overdue" | "paid" | "vacant";
export type StatusCobrancaFinal = "open" | "overdue" | "paid" | "partial" | "vacant";

export type EntradaPagamento = {
  aluguelCentavos: number;
  chargesCents: number;
  pagoCentavos: number;
  statusEscolhido: StatusEscolhido;
  vencimento: string;
  dataPagamento: string | null;
};

export type ResultadoPagamento =
  | { ok: true; aluguelCentavos: number; pagoCentavos: number; pendingCents: number; status: StatusCobrancaFinal; dataPagamento: string | null; vencimento: string }
  | { ok: false; erro: string };

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

function dataValida(data: string): boolean {
  if (!DATA_ISO.test(data)) return false;
  const [a, m, d] = data.split("-").map(Number);
  const teste = new Date(Date.UTC(a, m - 1, d));
  return teste.getUTCFullYear() === a && teste.getUTCMonth() === m - 1 && teste.getUTCDate() === d;
}

export function calcularPagamento(entrada: EntradaPagamento): ResultadoPagamento {
  if (!dataValida(entrada.vencimento)) return { ok: false, erro: "Informe um vencimento válido." };
  if (!Number.isInteger(entrada.pagoCentavos) || entrada.pagoCentavos < 0) return { ok: false, erro: "O valor pago não pode ser negativo." };
  // Em aberto = ainda não pago: valor e data não se aplicam, então são zerados sem erro (dez/2026).
  // Imóvel desocupado: não há aluguel no mês (zero), nem pagamento. Só sobram os encargos.
  const aberto = entrada.statusEscolhido === "open";
  const vago = entrada.statusEscolhido === "vacant";
  const e: EntradaPagamento = aberto || vago ? { ...entrada, pagoCentavos: 0, dataPagamento: null, aluguelCentavos: vago ? 0 : entrada.aluguelCentavos } : entrada;
  if (e.dataPagamento !== null && !dataValida(e.dataPagamento)) return { ok: false, erro: "Informe uma data de pagamento válida." };

  const total = e.aluguelCentavos + e.chargesCents;
  if (e.pagoCentavos > total) return { ok: false, erro: "O valor pago é maior que o total da cobrança." };
  if (e.statusEscolhido === "paid" && e.pagoCentavos === 0) return { ok: false, erro: "Para marcar como pago, informe o valor pago." };
  if (e.pagoCentavos > 0 && e.dataPagamento === null) return { ok: false, erro: "Informe a data do pagamento." };
  if (e.pagoCentavos === 0 && e.dataPagamento !== null) return { ok: false, erro: "Sem valor pago, não há data de pagamento." };

  // Status final: pago total = Pago; pago parcial = Parcial (automático); sem pagamento = o que foi escolhido.
  let status: StatusCobrancaFinal = e.statusEscolhido;
  if (e.pagoCentavos > 0) status = e.pagoCentavos >= total ? "paid" : "partial";

  return {
    ok: true,
    aluguelCentavos: e.aluguelCentavos,
    pagoCentavos: e.pagoCentavos,
    pendingCents: Math.max(0, total - e.pagoCentavos),
    status,
    dataPagamento: e.dataPagamento,
    vencimento: e.vencimento,
  };
}
