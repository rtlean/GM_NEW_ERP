import { describe, expect, it } from "vitest";
import { podeReabrirRelatorio } from "./relatorio-regras";

describe("podeReabrirRelatorio", () => {
  it("permite só ao administrador", () => {
    expect(podeReabrirRelatorio({ role: "admin" })).toBe(true);
    expect(podeReabrirRelatorio({ role: "user" })).toBe(false);
    expect(podeReabrirRelatorio(null)).toBe(false);
  });
});
