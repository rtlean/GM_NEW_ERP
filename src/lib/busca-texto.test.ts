import { describe, expect, it } from "vitest";
import { contemTexto, normalizarBusca } from "./busca-texto";

describe("busca de texto", () => {
  it("ignora maiúsculas, minúsculas e acentos", () => {
    expect(contemTexto("MARIA ALAIDE CAPELINI VANELI", "alaide")).toBe(true);
    expect(contemTexto("ADLEUSA DE OLIVEIRA BACHIETI", "adléusa")).toBe(true);
    expect(contemTexto("ANTONIO CARLOS BISSOLI", "antônio")).toBe(true);
  });

  it("busca vazia mostra tudo e termo ausente não passa", () => {
    expect(contemTexto("DANILO PERIATO", "   ")).toBe(true);
    expect(contemTexto("DANILO PERIATO", "bromatti")).toBe(false);
  });

  it("normaliza espaços extras", () => {
    expect(normalizarBusca("  Maria   Gorete ")).toBe("maria gorete");
  });
});
