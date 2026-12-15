import { describe, expect, it } from "vitest";
import { DESTINO_EXCLUSAO, VINCULOS, mensagemBloqueio } from "./exclusao-regras";

describe("exclusão definitiva", () => {
  it("sem vínculo, não há bloqueio", () => {
    expect(mensagemBloqueio([{ tabela: "contracts", quantidade: 0 }])).toBeNull();
  });

  it("com vínculo, a mensagem diz o que impede", () => {
    const msg = mensagemBloqueio([
      { tabela: "properties", quantidade: 2 },
      { tabela: "tenants", quantidade: 0 },
    ]);
    expect(msg).toContain("properties (2)");
    expect(msg).not.toContain("tenants");
  });

  it("toda tabela com exclusão tem destino e vínculos definidos", () => {
    for (const tabela of Object.keys(DESTINO_EXCLUSAO)) expect(VINCULOS[tabela]?.length).toBeGreaterThan(0);
  });
});
