// Regras puras do crédito na cobrança do locatário. Sem banco. Valores em centavos. Competência AAAA-MM.
// Crédito é passado como valor positivo (a magnitude). Débito é a soma dos lançamentos cobrados do locatário.

export type EntradaCalculoCobranca = {
  aluguelCentavos: number;
  debitosCentavos: number;
  creditosCentavos: number;
  pagoCentavos: number;
};

export type ResultadoCalculoCobranca = {
  /** Débitos menos créditos aplicados no mês. Fica em charges_cents. */
  chargesCents: number;
  /** Aluguel + charges - pago, sem valor negativo. Fica em pending_cents. */
  pendingCents: number;
  /** Crédito que não coube na cobrança do mês. Vira saldo a favor no mês seguinte. */
  excedenteCentavos: number;
};

/** Crédito abate primeiro a cobrança do mês (aluguel + débitos). O que sobrar vira saldo do mês seguinte. */
export function calcularCobrancaComLancamentos(entrada: EntradaCalculoCobranca): ResultadoCalculoCobranca {
  const bruto = entrada.aluguelCentavos + entrada.debitosCentavos;
  const aplicado = Math.min(entrada.creditosCentavos, bruto);
  const chargesCents = entrada.debitosCentavos - aplicado;
  return {
    chargesCents,
    pendingCents: Math.max(0, entrada.aluguelCentavos + chargesCents - entrada.pagoCentavos),
    excedenteCentavos: entrada.creditosCentavos - aplicado,
  };
}

/** Próxima competência: "2026-12" -> "2027-01". */
export function proximaCompetencia(competencia: string): string {
  const [ano, mes] = competencia.split("-").map(Number);
  const proximo = mes === 12 ? [ano + 1, 1] : [ano, mes + 1];
  return `${proximo[0]}-${String(proximo[1]).padStart(2, "0")}`;
}

/** Texto do saldo gravado como lançamento automático. Usado para achar o mesmo lançamento de novo. */
export function descricaoSaldo(competenciaOrigem: string): string {
  const [ano, mes] = competenciaOrigem.split("-");
  return `Saldo a favor de ${mes}/${ano} (crédito excedente)`;
}
