import "server-only";
import { obterClienteServidor } from "./supabase/server";
import { contratosAtivosPorLocatario } from "./contratos";
import { listarLocatarios } from "./locatarios";
import { TIPOS } from "./contratos-documentos-regras";
import {
  caminhoMinuta,
  situacaoAposEnvio,
  situacaoDoLocatario,
  validarMinuta,
  type ArquivoMinuta,
  type FiltroSituacao,
  type Situacao,
} from "./minutas-regras";

// Minutas de contrato por locatário (docs/historias/fatia-minutas.md, US-M.4).
// Várias minutas por locatário, na tabela minutas_arquivos. Arquivar não apaga: só marca arquivada.
// Arquivo no bucket privado "contract-drafts". Toda consulta filtra company_id = 1.

const EMPRESA_ID = 1;
const BUCKET = "contract-drafts";

export type LinhaMinuta = {
  locatarioId: number;
  nome: string;
  documento: string | null;
  contratoAtivo: boolean;
  situacao: Situacao;
  enviadoEm: string | null;
  enviadoPor: string | null;
};

export type ArquivoDoLocatario = ArquivoMinuta & {
  nome: string;
  enviadoPor: string | null;
  arquivada: boolean;
  arquivadaEm: string | null;
};

type LinhaBanco = {
  id: number;
  tenant_id: number;
  file_name: string;
  situacao: Situacao;
  enviado_em: string;
  arquivada: boolean;
  arquivada_em: string | null;
  users: { name: string | null } | null;
};

export async function listarMinutas(filtros: { busca?: string; situacao?: FiltroSituacao; soAtivos?: boolean }): Promise<LinhaMinuta[]> {
  const locatarios = await listarLocatarios({ busca: filtros.busca });
  const ids = locatarios.map((l) => l.id);
  const [contratos, arquivos] = await Promise.all([contratosAtivosPorLocatario(ids), arquivosAtivosPorLocatario(ids)]);

  return locatarios
    .map((l) => {
      const ativos = arquivos.get(l.id) ?? [];
      const recente = [...ativos].sort((a, b) => (b.enviadoEm < a.enviadoEm ? -1 : 1))[0];
      return {
        locatarioId: l.id,
        nome: l.nome,
        documento: l.documento,
        contratoAtivo: (contratos.get(l.id)?.length ?? 0) > 0,
        situacao: situacaoDoLocatario(ativos),
        enviadoEm: recente?.enviadoEm ?? null,
        enviadoPor: recente?.enviadoPor ?? null,
      };
    })
    .filter((l) => (!filtros.soAtivos || l.contratoAtivo) && (!filtros.situacao || filtros.situacao === "todas" || l.situacao === filtros.situacao));
}

async function arquivosAtivosPorLocatario(ids: number[]) {
  const mapa = new Map<number, ArquivoDoLocatario[]>();
  if (ids.length === 0) return mapa;
  const { data, error } = await obterClienteServidor()
    .from("minutas_arquivos")
    .select("id, tenant_id, file_name, situacao, enviado_em, arquivada, arquivada_em, users!minutas_arquivos_enviado_por_fkey(name)")
    .eq("company_id", EMPRESA_ID)
    .eq("arquivada", false)
    .in("tenant_id", ids);
  if (error) throw new Error("Não foi possível carregar as minutas.");
  for (const linha of (data ?? []) as unknown as LinhaBanco[]) {
    const lista = mapa.get(linha.tenant_id) ?? [];
    lista.push(paraArquivo(linha));
    mapa.set(linha.tenant_id, lista);
  }
  return mapa;
}

function paraArquivo(linha: LinhaBanco): ArquivoDoLocatario {
  return {
    id: linha.id,
    nome: linha.file_name,
    situacao: linha.situacao as ArquivoDoLocatario["situacao"],
    enviadoEm: linha.enviado_em,
    enviadoPor: linha.users?.name ?? null,
    arquivada: linha.arquivada,
    arquivadaEm: linha.arquivada_em,
  };
}

/** Todas as minutas de um locatário: ativas (da mais recente para a mais antiga) e arquivadas. */
export async function listarArquivosDoLocatario(locatarioId: number): Promise<{ ativas: ArquivoDoLocatario[]; arquivadas: ArquivoDoLocatario[] }> {
  const { data, error } = await obterClienteServidor()
    .from("minutas_arquivos")
    .select("id, tenant_id, file_name, situacao, enviado_em, arquivada, arquivada_em, users!minutas_arquivos_enviado_por_fkey(name)")
    .eq("company_id", EMPRESA_ID)
    .eq("tenant_id", locatarioId)
    .order("enviado_em", { ascending: false })
    .order("id", { ascending: false });
  if (error) throw new Error("Não foi possível carregar as minutas.");
  const todas = ((data ?? []) as unknown as LinhaBanco[]).map(paraArquivo);
  return { ativas: todas.filter((a) => !a.arquivada), arquivadas: todas.filter((a) => a.arquivada) };
}

export type EntradaMinuta = { locatarioId: number; arquivo: File; usuarioId: number; papel: "admin" | "user" };

/** Anexa uma nova minuta do locatário. Nenhuma minuta anterior é substituída. */
export async function anexarMinuta({ locatarioId, arquivo, usuarioId, papel }: EntradaMinuta): Promise<Situacao> {
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const conferencia = validarMinuta({ nome: arquivo.name, bytes });
  if (!conferencia.ok) throw new Error(conferencia.erro);

  const db = obterClienteServidor();
  const { data: locatario, error: erroLocatario } = await db
    .from("tenants")
    .select("id")
    .eq("company_id", EMPRESA_ID)
    .eq("id", locatarioId)
    .maybeSingle();
  if (erroLocatario) throw new Error("Não foi possível carregar o locatário.");
  if (!locatario) throw new Error("Locatário não encontrado.");

  const chave = caminhoMinuta(EMPRESA_ID, locatarioId, crypto.randomUUID());
  const { error: erroEnvio } = await db.storage.from(BUCKET).upload(chave, bytes, { contentType: TIPOS.docx.mime, upsert: false });
  if (erroEnvio) throw new Error("Não foi possível guardar a minuta. Tente de novo.");

  const situacao = situacaoAposEnvio(papel);
  const { data: criado, error: erroRegistro } = await db
    .from("minutas_arquivos")
    .insert({
      company_id: EMPRESA_ID,
      tenant_id: locatarioId,
      file_name: arquivo.name.slice(0, 255),
      storage_key: chave,
      situacao,
      enviado_por: usuarioId,
      enviado_em: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (erroRegistro || !criado) throw new Error("A minuta foi guardada, mas não foi possível registrar a situação. Tente de novo.");

  await auditar(usuarioId, locatarioId, "minuta.anexada", { situacao, arquivo: arquivo.name, arquivoId: criado.id });
  return situacao;
}

/** Arquiva ou restaura uma minuta. Não apaga nada: só muda a marcação. Quem chama confere se é administrador. */
export async function definirArquivamento({ arquivoId, usuarioId, arquivar }: { arquivoId: number; usuarioId: number; arquivar: boolean }): Promise<number> {
  const db = obterClienteServidor();
  const { data, error } = await db
    .from("minutas_arquivos")
    .update(arquivar ? { arquivada: true, arquivada_em: new Date().toISOString(), arquivada_por: usuarioId } : { arquivada: false, arquivada_em: null, arquivada_por: null })
    .eq("company_id", EMPRESA_ID)
    .eq("id", arquivoId)
    .select("tenant_id")
    .maybeSingle();
  if (error) throw new Error("Não foi possível atualizar a minuta. Tente de novo.");
  if (!data) throw new Error("Minuta não encontrada.");
  await auditar(usuarioId, data.tenant_id, arquivar ? "minuta.arquivada" : "minuta.restaurada", { arquivoId });
  return data.tenant_id;
}

/** Bytes e nome do locatário para o download de uma minuta específica. Null se não existir. */
export async function baixarArquivo(arquivoId: number): Promise<{ bytes: Uint8Array; locatario: string; nomeOriginal: string; enviadoEm: string } | null> {
  const db = obterClienteServidor();
  const { data, error } = await db
    .from("minutas_arquivos")
    .select("storage_key, file_name, enviado_em, tenants(full_name)")
    .eq("company_id", EMPRESA_ID)
    .eq("id", arquivoId)
    .maybeSingle();
  if (error) throw new Error("Não foi possível carregar a minuta.");
  if (!data) return null;

  const { data: arquivo, error: erroArquivo } = await db.storage.from(BUCKET).download(data.storage_key);
  if (erroArquivo || !arquivo) throw new Error("Não foi possível abrir a minuta.");
  const locatario = (data.tenants as unknown as { full_name: string } | null)?.full_name ?? "locatario";
  return { bytes: new Uint8Array(await arquivo.arrayBuffer()), locatario, nomeOriginal: data.file_name, enviadoEm: data.enviado_em };
}

async function auditar(usuarioId: number, locatarioId: number, acao: string, detalhes: Record<string, unknown>) {
  const { error } = await obterClienteServidor().from("audit_events").insert({
    company_id: EMPRESA_ID,
    user_id: usuarioId,
    entity: "tenant",
    entity_id: locatarioId,
    action: acao,
    metadata: JSON.stringify(detalhes),
  });
  if (error) throw new Error("A ação foi feita, mas não foi possível registrar na auditoria. Avise o dono do projeto.");
}
