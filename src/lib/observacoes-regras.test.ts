import { describe, expect, it } from "vitest";
import { MAXIMO_CARACTERES_OBSERVACAO, normalizarObservacao } from "./observacoes-regras";

describe("normalizarObservacao", () => {
  it("tira espaços das pontas", () => {
    expect(normalizarObservacao("  Locatário pagou dia 10.  ")).toEqual({ ok: true, texto: "Locatário pagou dia 10." });
  });

  it("aceita vazio, que apaga a observação", () => {
    expect(normalizarObservacao("   ")).toEqual({ ok: true, texto: "" });
  });

  it("aceita exatamente o limite", () => {
    const limite = "a".repeat(MAXIMO_CARACTERES_OBSERVACAO);
    expect(normalizarObservacao(limite)).toEqual({ ok: true, texto: limite });
  });

  it("recusa texto acima do limite", () => {
    const resultado = normalizarObservacao("a".repeat(MAXIMO_CARACTERES_OBSERVACAO + 1));
    expect(resultado.ok).toBe(false);
  });
});
