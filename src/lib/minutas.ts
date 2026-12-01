import "server-only";
import { obterClienteServidor } from "./supabase/server";
import { contratosAtivosPorLocatario } from "./contratos";
import { listarLocatarios } from "./locatarios";
import { TIPOS } from "./contratos-documentos-regras";
import { caminhoMinuta, situacaoAposEnvio, validarMinuta, type FiltroSituacao, type Situacao } from "./minutas-regras";

// Minutas de contrato por locatário (docs/historias/fatia-minutas.md). Só a versão mais recente.
// Arquivo no bucket privado "contract-drafts"; registro em minutas_locatarios. Toda consulta filtra company_id = 1.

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

export async function listarMinutas(filtros: { busca?: string; situacao?: FiltroSituacao; soAtivos?: boolean }): Promise<LinhaMinuta[]> {
  const locatarios = await listarLocatarios({ busca: filtros.busca });
  const ids = locatarios.map((l) => l.id);
  const [contratos, minutas] = await Promise.all([contratosAtivosPorLocatario(ids), minutasPorLocatario(ids)]);

  return locatarios
    .map((l) => {
      const m = minutas.get(l.id);
      return {
        locatarioId: l.id,
        nome: l.nome,
        documento: l.documento,
        contratoAtivo: (contratos.get(l.id)?.length ?? 0) > 0,
        situacao: (m?.situacao ?? "sem-minuta") as Situacao,
        enviadoEm: m?.enviadoEm ?? null,
        enviadoPor: m?.enviadoPor ?? null,
      };
    })
    .filter((l) => (!filtros.soAtivos || l.contratoAtivo) && (!filtros.situacao || filtros.situacao === "todas" || l.situacao === filtros.situacao));
}

async function minutasPorLocatario(ids: number[]) {
  const mapa = new Map<number, { situacao: Situacao; enviadoEm: string; enviadoPor: string | null }>();
  if (ids.length === 0) return mapa;
  const { data, error } = await obterClienteServidor()
    .from("minutas_locatarios")
    .select("tenant_id, situacao, enviado_em, users(name)")
    .eq("company_id", EMPRESA_ID)
    .in("tenant_id", ids);
  if (error) throw new Error("Não foi possível carregar as minutas.");
  for (const m of data ?? []) {
    const usuario = m.users as unknown as { name: string | null } | null;
    mapa.set(m.tenant_id, { situacao: m.situacao as Situacao, enviadoEm: m.enviado_em, enviadoPor: usuario?.name ?? null });
  }
  return mapa;
}

export type EntradaMinuta = { locatarioId: number; arquivo: File; usuarioId: number; papel: "admin" | "user" };

/** Anexa ou substitui a minuta do locatário. A anterior deixa de existir (decisão: só a mais recente). */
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

  const chave = caminhoMinuta(EMPRESA_ID, locatarioId);
  const { error: erroEnvio } = await db.storage.from(BUCKET).upload(chave, bytes, { contentType: TIPOS.docx.mime, upsert: true });
  if (erroEnvio) throw new Error("Não foi possível guardar a minuta. Tente de novo.");

  const situacao = situacaoAposEnvio(papel);
  const { error: erroRegistro } = await db.from("minutas_locatarios").upsert(
    {
      company_id: EMPRESA_ID,
      tenant_id: locatarioId,
      file_name: arquivo.name.slice(0, 255),
      storage_key: chave,
      situacao,
      enviado_por: usuarioId,
      enviado_em: new Date().toISOString(),
    },
    { onConflict: "company_id,tenant_id" },
  );
  if (erroRegistro) throw new Error("A minuta foi guardada, mas não foi possível registrar a situação. Tente de novo.");

  const { error: erroAuditoria } = await db.from("audit_events").insert({
    company_id: EMPRESA_ID,
    user_id: usuarioId,
    entity: "tenant",
    entity_id: locatarioId,
    action: "minuta.anexada",
    metadata: JSON.stringify({ situacao, arquivo: arquivo.name }),
  });
  if (erroAuditoria) throw new Error("A minuta foi guardada, mas não foi possível registrar na auditoria. Avise o dono do projeto.");

  return situacao;
}

/** Bytes e nome do locatário para o download. Null se não houver minuta. */
export async function baixarMinuta(locatarioId: number): Promise<{ bytes: Uint8Array; locatario: string } | null> {
  const db = obterClienteServidor();
  const { data, error } = await db
    .from("minutas_locatarios")
    .select("storage_key, tenants(full_name)")
    .eq("company_id", EMPRESA_ID)
    .eq("tenant_id", locatarioId)
    .maybeSingle();
  if (error) throw new Error("Não foi possível carregar a minuta.");
  if (!data) return null;

  const { data: arquivo, error: erroArquivo } = await db.storage.from(BUCKET).download(data.storage_key);
  if (erroArquivo || !arquivo) throw new Error("Não foi possível abrir a minuta.");
  const locatario = (data.tenants as unknown as { full_name: string } | null)?.full_name ?? "locatario";
  return { bytes: new Uint8Array(await arquivo.arrayBuffer()), locatario };
}
