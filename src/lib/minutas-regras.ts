import { nomeLimpo, validarDocumento } from "./contratos-documentos-regras";

// Regras puras da aba Minutas (docs/historias/fatia-minutas.md). Sem banco nem Storage, para serem testadas.

export type Situacao = "sem-minuta" | "aguardando" | "preenchida";

export const ROTULO_SITUACAO: Record<Situacao, string> = {
  "sem-minuta": "Sem minuta",
  aguardando: "Aguardando preenchimento",
  preenchida: "Preenchida",
};

/** Envio do dono (admin) deixa a minuta aguardando; envio da secretária (operacional) marca como preenchida. */
export function situacaoAposEnvio(papel: "admin" | "user"): Exclude<Situacao, "sem-minuta"> {
  return papel === "admin" ? "aguardando" : "preenchida";
}

/** Só Word (.docx) até 10 MB, conferindo o conteúdo do arquivo. */
export function validarMinuta(entrada: { nome: string; bytes: Uint8Array }): { ok: true } | { ok: false; erro: string } {
  if (!entrada.nome.trim().toLowerCase().endsWith(".docx")) return { ok: false, erro: "Envie um arquivo Word (.docx)." };
  const r = validarDocumento(entrada);
  return r.ok ? { ok: true } : { ok: false, erro: r.erro };
}

/** Cada envio ganha um caminho novo (com identificador único): nada é sobrescrito. */
export function caminhoMinuta(empresaId: number, locatarioId: number, identificador: string): string {
  return `minutas/${empresaId}/${locatarioId}/${identificador}.docx`;
}

export type ArquivoMinuta = { id: number; situacao: Exclude<Situacao, "sem-minuta">; enviadoEm: string };

/** A situação do locatário vem da minuta mais recente (arquivadas não contam). */
export function minutaMaisRecente<T extends ArquivoMinuta>(arquivos: T[]): T | null {
  if (arquivos.length === 0) return null;
  return [...arquivos].sort((a, b) => (b.enviadoEm < a.enviadoEm ? -1 : b.enviadoEm > a.enviadoEm ? 1 : b.id - a.id))[0];
}

/** Situação mostrada na lista: sem minuta, ou a da minuta mais recente. */
export function situacaoDoLocatario(arquivos: ArquivoMinuta[]): Situacao {
  return minutaMaisRecente(arquivos)?.situacao ?? "sem-minuta";
}

/** "Minuta_Joao-da-Silva_2026-12-01.docx" */
export function nomeDownload(locatario: string, data: Date): string {
  return `Minuta_${nomeLimpo(locatario)}_${data.toISOString().slice(0, 10)}.docx`;
}

export type FiltroSituacao = "todas" | Situacao;

export function lerFiltroSituacao(valor: string | undefined): FiltroSituacao {
  return valor === "sem-minuta" || valor === "aguardando" || valor === "preenchida" ? valor : "todas";
}

export function contarSituacoes(situacoes: Situacao[]): Record<Situacao, number> {
  const total: Record<Situacao, number> = { "sem-minuta": 0, aguardando: 0, preenchida: 0 };
  for (const s of situacoes) total[s]++;
  return total;
}
