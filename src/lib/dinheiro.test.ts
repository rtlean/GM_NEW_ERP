import { describe, expect, it } from "vitest";
import { centavosParaCampo, completarValor, formatarReais, mascararValor } from "./dinheiro";

describe("formatarReais", () => {
  it("mostra centavos como reais no padrão brasileiro", () => {
    expect(formatarReais(120000)).toBe("R$ 1.200,00");
    expect(formatarReais(5)).toBe("R$ 0,05");
    expect(formatarReais(0)).toBe("R$ 0,00");
  });
});

describe("mascararValor (enquanto digita)", () => {
  it("põe separador de milhar sem tirar a vírgula", () => {
    expect(mascararValor("1200")).toBe("1.200");
    expect(mascararValor("1200000")).toBe("1.200.000");
    expect(mascararValor("1200,5")).toBe("1.200,5");
    expect(mascararValor("1200,555")).toBe("1.200,55");
  });

  it("aceita texto já formatado e remove letras", () => {
    expect(mascararValor("1.200,00")).toBe("1.200,00");
    expect(mascararValor("12a3b")).toBe("123");
    expect(mascararValor("")).toBe("");
    expect(mascararValor("007")).toBe("7");
  });
});

describe("completarValor (ao sair do campo)", () => {
  it("completa com centavos zerados", () => {
    expect(completarValor("1200")).toBe("1.200,00");
    expect(completarValor("1200,5")).toBe("1.200,50");
    expect(completarValor(",5")).toBe("0,50");
    expect(completarValor("")).toBe("");
  });
});

describe("centavosParaCampo", () => {
  it("devolve o texto de edição no padrão do campo", () => {
    expect(centavosParaCampo(250000)).toBe("2.500,00");
    expect(centavosParaCampo(5)).toBe("0,05");
  });
});

describe("máscara com ponto decimal (600.56 não pode virar 60.056)", () => {
  it("ponto seguido de 2 números vira centavos", () => {
    expect(mascararValor("600.56")).toBe("600,56");
    expect(completarValor("600.56")).toBe("600,56");
  });
  it("ponto seguido de 1 número vira centavos", () => {
    expect(completarValor("600.5")).toBe("600,50");
  });
  it("ponto com 3 números continua sendo milhar", () => {
    expect(mascararValor("1.200")).toBe("1.200");
    expect(completarValor("1.200")).toBe("1.200,00");
  });
  it("vírgula digitada com centavos continua igual", () => {
    expect(mascararValor("600,56")).toBe("600,56");
    expect(completarValor("600,5")).toBe("600,50");
  });
});
