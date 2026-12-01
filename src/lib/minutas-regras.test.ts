import { describe, expect, it } from "vitest";
import { caminhoMinuta, contarSituacoes, lerFiltroSituacao, minutaMaisRecente, nomeDownload, situacaoAposEnvio, situacaoDoLocatario, validarMinuta } from "./minutas-regras";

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
  it("cada envio ganha caminho próprio (nada é sobrescrito)", () => {
    expect(caminhoMinuta(1, 42, "abc")).toBe("minutas/1/42/abc.docx");
    expect(caminhoMinuta(1, 42, "abc")).not.toBe(caminhoMinuta(1, 42, "def"));
  });
  it("situação do locatário segue a minuta mais recente", () => {
    const antiga = { id: 1, situacao: "aguardando" as const, enviadoEm: "2026-11-01T10:00:00Z" };
    const nova = { id: 2, situacao: "preenchida" as const, enviadoEm: "2026-12-01T10:00:00Z" };
    expect(minutaMaisRecente([antiga, nova])?.id).toBe(2);
    expect(situacaoDoLocatario([antiga, nova])).toBe("preenchida");
    expect(situacaoDoLocatario([nova, antiga])).toBe("preenchida");
    expect(situacaoDoLocatario([])).toBe("sem-minuta");
  });
  it("mesmo horário: vale o identificador maior", () => {
    const a = { id: 5, situacao: "aguardando" as const, enviadoEm: "2026-12-01T10:00:00Z" };
    const b = { id: 6, situacao: "preenchida" as const, enviadoEm: "2026-12-01T10:00:00Z" };
    expect(minutaMaisRecente([a, b])?.id).toBe(6);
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
