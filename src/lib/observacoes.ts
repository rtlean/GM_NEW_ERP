// Observações manuais do relatório mensal por locador (dez/2026). Toda consulta filtra company_id = 1.
// Não apaga nada: salvar troca o texto, e cada alteração fica na auditoria. Mês fechado não aceita alteração.
import { obterClienteServidor } from "./supabase/server";
import { exigirRelatorioAberto } from "./fechamento-guarda";
import { normalizarObservacao } from "./observacoes-regras";

const EMPRESA_ID = 1;

/** Texto da observação da competência, ou vazio quando não há. */
export async function buscarObservacoes(ownerId: number, competencia: string): Promise<string> {
  const { data, error } = await obterClienteServidor()
    .from("relatorio_observacoes")
    .select("texto")
    .eq("company_id", EMPRESA_ID)
    .eq("owner_id", ownerId)
    .eq("competence", competencia)
    .maybeSingle();
  if (error) throw new Error("Não foi possível carregar as observações do relatório.");
  return data?.texto ?? "";
}

export async function salvarObservacoes({ ownerId, competencia, texto, usuarioId }: { ownerId: number; competencia: string; texto: string; usuarioId: number }): Promise<void> {
  const limpo = normalizarObservacao(texto);
  if (!limpo.ok) throw new Error(limpo.erro);
  await exigirRelatorioAberto(ownerId, competencia);

  const db = obterClienteServidor();
  const { error } = await db.from("relatorio_observacoes").upsert(
    {
      company_id: EMPRESA_ID,
      owner_id: ownerId,
      competence: competencia,
      texto: limpo.texto,
      updated_at: new Date().toISOString(),
      updated_by: usuarioId,
    },
    { onConflict: "company_id,owner_id,competence" },
  );
  if (error) throw new Error("Não foi possível salvar as observações. Tente de novo.");

  const evento = {
    company_id: EMPRESA_ID,
    user_id: usuarioId,
    entity: "report",
    action: "report.notes_saved",
    metadata: JSON.stringify({ ownerId, competencia, caracteres: limpo.texto.length }),
  };
  const primeira = await db.from("audit_events").insert(evento);
  if (primeira.error) {
    const segunda = await db.from("audit_events").insert(evento);
    if (segunda.error) throw new Error("As observações foram salvas, mas não foi possível registrar na auditoria. Avise o dono do projeto.");
  }
}
