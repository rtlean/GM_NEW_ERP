import { describe, expect, it } from "vitest";
import { calcularPagamento } from "./cobrancas-pagamento-regras";

const base = { aluguelCentavos: 100000, chargesCents: 5000, statusEscolhido: "open" as const, vencimento: "2026-12-20", dataPagamento: null };

describe("calcularPagamento", () => {
  it("sem pagamento mantém o status escolhido e a pendência é o total", () => {
    const r = calcularPagamento({ ...base, pagoCentavos: 0 });
    expect(r).toMatchObject({ ok: true, status: "open", pendingCents: 105000 });
  });

  it("pago com o total vira Pago e zera a pendência", () => {
    const r = calcularPagamento({ ...base, pagoCentavos: 105000, statusEscolhido: "paid", dataPagamento: "2026-12-14" });
    expect(r).toMatchObject({ ok: true, status: "paid", pendingCents: 0 });
  });

  it("pago menor que o total vira Parcial automaticamente", () => {
    const r = calcularPagamento({ ...base, pagoCentavos: 50000, statusEscolhido: "paid", dataPagamento: "2026-12-14" });
    expect(r).toMatchObject({ ok: true, status: "partial", pendingCents: 55000 });
  });

  it("exige data quando há valor pago", () => {
    expect(calcularPagamento({ ...base, statusEscolhido: "overdue", pagoCentavos: 1000 })).toMatchObject({ ok: false });
  });

  it("Em aberto não exige data: valor e data são zerados e a cobrança fica em aberto", () => {
    const r = calcularPagamento({ ...base, pagoCentavos: 1000 });
    expect(r).toMatchObject({ ok: true, status: "open", pagoCentavos: 0, dataPagamento: null, pendingCents: 105000 });
  });

  it("não aceita data de pagamento sem valor pago", () => {
    expect(calcularPagamento({ ...base, statusEscolhido: "overdue", pagoCentavos: 0, dataPagamento: "2026-12-14" })).toMatchObject({ ok: false });
  });

  it("não aceita Pago sem valor", () => {
    expect(calcularPagamento({ ...base, pagoCentavos: 0, statusEscolhido: "paid" })).toMatchObject({ ok: false });
  });

  it("não aceita pagamento acima do total", () => {
    expect(calcularPagamento({ ...base, statusEscolhido: "overdue", pagoCentavos: 105001, dataPagamento: "2026-12-14" })).toMatchObject({ ok: false });
  });

  it("aceita vencimento em qualquer dia válido e recusa data inexistente", () => {
    expect(calcularPagamento({ ...base, pagoCentavos: 0, vencimento: "2026-12-27" })).toMatchObject({ ok: true, vencimento: "2026-12-27" });
    expect(calcularPagamento({ ...base, pagoCentavos: 0, vencimento: "2026-02-30" })).toMatchObject({ ok: false });
  });
});

describe("Imóvel desocupado", () => {
  it("zera aluguel e pagamento; sobram só os encargos", () => {
    const r = calcularPagamento({ ...base, statusEscolhido: "vacant", pagoCentavos: 999 });
    expect(r).toMatchObject({ ok: true, aluguelCentavos: 0, pagoCentavos: 0, pendingCents: 5000, status: "vacant", dataPagamento: null });
  });
});
