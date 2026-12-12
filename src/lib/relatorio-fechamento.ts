// Fechar e reabrir o relatório mensal de um locador (dez/2026). Fechar grava uma foto dos números.
// Reabrir só marca reopened_at: nada é apagado. A permissão de reabrir é checada na action (só admin).
import { obterClienteServidor } from "./supabase/server";
import type { Json } from "./database.types";
import { buscarFechamentoAberto } from "./fechamento-guarda";
import { montarRelatorioAoVivo } from "./relatorio";

const EMPRESA_ID = 1;

export async function fecharRelatorio({ ownerId, competencia, usuarioId }: { ownerId: number; competencia: string; usuarioId: number }): Promise<void> {
  if (await buscarFechamentoAberto(ownerId, competencia)) throw new Error("Este relatório já está fechado.");
  const relatorio = await montarRelatorioAoVivo(ownerId, competencia);
  if (!relatorio) throw new Error("Locador não encontrado.");

  const db = obterClienteServidor();
  const { data, error } = await db
    .from("relatorio_fechamentos")
    .insert({ company_id: EMPRESA_ID, owner_id: ownerId, competence: competencia, closed_by: usuarioId, snapshot: relatorio as unknown as Json })
    .select("id")
    .single();
  // Índice único de fechamento aberto: se dois cliques chegarem juntos, o segundo cai aqui.
  if (error?.code === "23505") throw new Error("Este relatório já está fechado.");
  if (error || !data) throw new Error("Não foi possível fechar o relatório. Tente de novo.");

  const evento = {
    company_id: EMPRESA_ID,
    user_id: usuarioId,
    entity: "report",
    entity_id: data.id,
    action: "report.closed",
    metadata: JSON.stringify({ ownerId, competencia }),
  };
  const primeira = await db.from("audit_events").insert(evento);
  if (primeira.error) {
    const segunda = await db.from("audit_events").insert(evento);
    if (segunda.error) throw new Error("O relatório foi fechado, mas não foi possível registrar na auditoria. Avise o dono do projeto.");
  }
}

export async function reabrirRelatorio({ ownerId, competencia, usuarioId }: { ownerId: number; competencia: string; usuarioId: number }): Promise<void> {
  const db = obterClienteServidor();
  const { data, error } = await db
    .from("relatorio_fechamentos")
    .update({ reopened_at: new Date().toISOString(), reopened_by: usuarioId })
    .eq("company_id", EMPRESA_ID)
    .eq("owner_id", ownerId)
    .eq("competence", competencia)
    .is("reopened_at", null)
    .select("id")
    .maybeSingle();
  if (error) throw new Error("Não foi possível reabrir o relatório. Tente de novo.");
  if (!data) throw new Error("Este relatório não está fechado.");

  const evento = {
    company_id: EMPRESA_ID,
    user_id: usuarioId,
    entity: "report",
    entity_id: data.id,
    action: "report.reopened",
    metadata: JSON.stringify({ ownerId, competencia }),
  };
  const primeira = await db.from("audit_events").insert(evento);
  if (primeira.error) {
    const segunda = await db.from("audit_events").insert(evento);
    if (segunda.error) throw new Error("O relatório foi reaberto, mas não foi possível registrar na auditoria. Avise o dono do projeto.");
  }
}
