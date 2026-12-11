import { describe, expect, it } from "vitest";
import { calcularCobrancaComLancamentos, descricaoSaldo, proximaCompetencia } from "./cobrancas-saldo-regras";

describe("calcularCobrancaComLancamentos", () => {
  it("sem lançamentos, a cobrança é só o aluguel", () => {
    expect(calcularCobrancaComLancamentos({ aluguelCentavos: 100000, debitosCentavos: 0, creditosCentavos: 0, pagoCentavos: 0 })).toEqual({
      chargesCents: 0,
      pendingCents: 100000,
      excedenteCentavos: 0,
    });
  });

  it("débito soma na cobrança do mês", () => {
    const r = calcularCobrancaComLancamentos({ aluguelCentavos: 100000, debitosCentavos: 20056, creditosCentavos: 0, pagoCentavos: 0 });
    expect(r.pendingCents).toBe(120056);
    expect(r.chargesCents).toBe(20056);
  });

  it("crédito menor que a cobrança abate o mês e não gera excedente", () => {
    const r = calcularCobrancaComLancamentos({ aluguelCentavos: 100000, debitosCentavos: 20000, creditosCentavos: 30000, pagoCentavos: 0 });
    expect(r.pendingCents).toBe(90000);
    expect(r.chargesCents).toBe(-10000);
    expect(r.excedenteCentavos).toBe(0);
  });

  it("crédito maior que a cobrança zera o mês e o excedente vai para o próximo", () => {
    const r = calcularCobrancaComLancamentos({ aluguelCentavos: 100000, debitosCentavos: 0, creditosCentavos: 150000, pagoCentavos: 0 });
    expect(r.pendingCents).toBe(0);
    expect(r.excedenteCentavos).toBe(50000);
  });

  it("já pago abate a pendência, sem ficar negativa", () => {
    const r = calcularCobrancaComLancamentos({ aluguelCentavos: 100000, debitosCentavos: 0, creditosCentavos: 0, pagoCentavos: 150000 });
    expect(r.pendingCents).toBe(0);
  });
});

describe("competências e texto do saldo", () => {
  it("avança o mês, inclusive a virada de ano", () => {
    expect(proximaCompetencia("2026-11")).toBe("2026-12");
    expect(proximaCompetencia("2026-12")).toBe("2027-01");
  });

  it("descreve o saldo com a competência de origem em MM/AAAA", () => {
    expect(descricaoSaldo("2026-12")).toBe("Saldo a favor de 12/2026 (crédito excedente)");
  });
});
