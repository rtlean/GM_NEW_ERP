import { describe, expect, it } from "vitest";
import { completarCobrancasComContratos } from "./relatorio-regras";

const contratos = [
  { id: 1, tenantId: 10, propertyId: 100, aluguelCentavos: 90000 },
  { id: 2, tenantId: 11, propertyId: 101, aluguelCentavos: 80000 },
  { id: 3, tenantId: 12, propertyId: 999, aluguelCentavos: 70000 },
];
const meus = new Set([100, 101]);

describe("completarCobrancasComContratos", () => {
  it("mantém as cobranças existentes e acrescenta só os contratos do locador sem cobrança", () => {
    const cobrancas = [{ contratoId: 1, tenantId: 10, propertyId: 100, aluguelCentavos: 90000, pagoCentavos: 90000, status: "paid" as const }];
    const r = completarCobrancasComContratos(cobrancas, contratos, meus);
    expect(r.map((c) => c.contratoId)).toEqual([1, 2]);
    expect(r[0]).toBe(cobrancas[0]);
    expect(r[1]).toMatchObject({ aluguelCentavos: 80000, pagoCentavos: 0, pendenciaCentavos: 0, status: "open" });
  });

  it("não mostra contrato de imóvel de outro locador", () => {
    const r = completarCobrancasComContratos([], contratos, meus);
    expect(r.map((c) => c.contratoId)).toEqual([1, 2]);
  });

  it("sem cobrança nenhuma, mostra todos os contratos do locador", () => {
    expect(completarCobrancasComContratos([], contratos, meus)).toHaveLength(2);
  });
});
