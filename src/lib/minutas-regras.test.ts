import { describe, expect, it } from "vitest";
import { caminhoMinuta, contarSituacoes, lerFiltroSituacao, nomeDownload, situacaoAposEnvio, validarMinuta } from "./minutas-regras";

const docx = () => {
  const b = new Uint8Array(200);
  b.set([0x50, 0x4b, 0x03, 0x04]);
  b.set(new TextEncoder().encode("word/document.xml"), 30);
  return b;
};

describe("validarMinuta", () => {
  it("aceita .docx válido", () => {
    expect(validarMinuta({ nome: "Minuta.DOCX", bytes: docx() })).toEqual({ ok: true });
  });
  it("recusa PDF e .doc", () => {
    expect(validarMinuta({ nome: "a.pdf", bytes: docx() })).toEqual({ ok: false, erro: "Envie um arquivo Word (.docx)." });
    expect(validarMinuta({ nome: "a.doc", bytes: docx() })).toEqual({ ok: false, erro: "Envie um arquivo Word (.docx)." });
  });
  it("recusa arquivo renomeado e arquivo acima de 10 MB", () => {
    expect(validarMinuta({ nome: "a.docx", bytes: new Uint8Array([1, 2, 3, 4]) }).ok).toBe(false);
    const grande = new Uint8Array(10 * 1024 * 1024 + 1);
    expect(validarMinuta({ nome: "a.docx", bytes: grande })).toEqual({ ok: false, erro: "O arquivo passa de 10 MB." });
  });
});

describe("regras da minuta", () => {
  it("situação depende de quem envia", () => {
    expect(situacaoAposEnvio("admin")).toBe("aguardando");
    expect(situacaoAposEnvio("user")).toBe("preenchida");
  });
  it("um caminho fixo por locatário (substitui o anterior)", () => {
    expect(caminhoMinuta(1, 42)).toBe("minutas/1/42.docx");
  });
  it("nome do download", () => {
    expect(nomeDownload("João da Silva", new Date("2026-12-01T15:00:00Z"))).toBe("Minuta_Joao-da-Silva_2026-12-01.docx");
  });
  it("filtro e contagem", () => {
    expect(lerFiltroSituacao("preenchida")).toBe("preenchida");
    expect(lerFiltroSituacao("x")).toBe("todas");
    expect(contarSituacoes(["sem-minuta", "aguardando", "aguardando"])).toEqual({ "sem-minuta": 1, aguardando: 2, preenchida: 0 });
  });
});
