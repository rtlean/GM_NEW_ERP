import "server-only";
import { obterClienteServidor } from "./supabase/server";
import { definirArquivamento, listarArquivosDoLocatario } from "./minutas";
import { hojeSaoPaulo } from "./contratos-encerrar-regras";

// Exclusão do vínculo locatário × locador × imóvel (decisão do dono, 11/12/2026). Por status, sem apagar nada:
// 1) cobranças em aberto viram "cancelled"; cobranças pagas ficam como estão.
// 2) contrato vira "ended" (encerrado) com data de fim de hoje.
// 3) minutas do locatário são arquivadas, mas só se ele não tiver outro contrato ativo (minuta é do locatário, não do vínculo).
// Cada passo é repetível: se algo falhar no meio, rodar de novo completa o que faltou.
// Toda consulta filtra company_id = 1.

const EMPRESA_ID = 1;
const STATUS_EM_ABERTO = ["open", "overdue"];

export type EntradaExcluirVinculo = { contratoId: number; usuarioId: number; confirmouHistorico: boolean };

export async function excluirVinculo({ contratoId, usuarioId, confirmouHistorico }: EntradaExcluirVinculo): Promise<void> {
  const db = obterClienteServidor();

  const { data: contrato, error: erroContrato } = await db
    .from("contracts")
    .select("id, tenant_id, status")
    .eq("company_id", EMPRESA_ID)
    .eq("id", contratoId)
    .maybeSingle();
  if (erroContrato) throw new Error("Não foi possível carregar o contrato.");
  if (!contrato) throw new Error("Contrato não encontrado.");

  const { data: cobrancas, error: erroCobrancas } = await db
    .from("monthly_entries")
    .select("id, status, paid_cents")
    .eq("company_id", EMPRESA_ID)
    .eq("contract_id", contratoId);
  if (erroCobrancas) throw new Error("Não foi possível carregar as cobranças do contrato.");

  const temPagamento = (cobrancas ?? []).some((c) => c.paid_cents > 0 || c.status === "paid" || c.status === "partial");
  if (temPagamento && !confirmouHistorico) {
    throw new Error("Este contrato tem cobranças pagas. Confirme que o histórico pode sair das telas para excluir.");
  }

  const emAberto = (cobrancas ?? []).filter((c) => STATUS_EM_ABERTO.includes(c.status)).map((c) => c.id);
  if (emAberto.length > 0) {
    const { error } = await db.from("monthly_entries").update({ status: "cancelled" }).eq("company_id", EMPRESA_ID).in("id", emAberto);
    if (error) throw new Error("Não foi possível cancelar as cobranças em aberto. Tente de novo.");
  }

  if (contrato.status !== "ended") {
    const { error } = await db
      .from("contracts")
      .update({ status: "ended", end_date: `${hojeSaoPaulo()}T00:00:00-03:00` })
      .eq("company_id", EMPRESA_ID)
      .eq("id", contratoId);
    if (error) throw new Error("Não foi possível encerrar o contrato. Tente de novo.");
  }

  const { count, error: erroOutros } = await db
    .from("contracts")
    .select("id", { count: "exact", head: true })
    .eq("company_id", EMPRESA_ID)
    .eq("tenant_id", contrato.tenant_id)
    .eq("status", "active");
  if (erroOutros) throw new Error("Não foi possível conferir outros contratos do locatário.");
  if ((count ?? 0) === 0) {
    const { ativas } = await listarArquivosDoLocatario(contrato.tenant_id);
    for (const minuta of ativas) {
      await definirArquivamento({ arquivoId: minuta.id, usuarioId, arquivar: true });
    }
  }

  const evento = {
    company_id: EMPRESA_ID,
    user_id: usuarioId,
    entity: "contract",
    entity_id: contratoId,
    action: "contract.vinculo_excluido",
    metadata: JSON.stringify({ tenantId: contrato.tenant_id, cobrancasCanceladas: emAberto.length, historicoPago: temPagamento }),
  };
  const primeira = await db.from("audit_events").insert(evento);
  if (!primeira.error) return;
  const segunda = await db.from("audit_events").insert(evento);
  if (segunda.error) {
    throw new Error(`A exclusão foi feita (contrato ${contratoId}), mas não foi possível registrar na auditoria. Avise o dono do projeto.`);
  }
}

/** Exclui o vínculo do locatário com todos os imóveis (contratos ativos). Confere cobrança paga antes de mexer em qualquer um. */
export async function excluirVinculosDoLocatario({ tenantId, usuarioId, confirmouHistorico }: { tenantId: number; usuarioId: number; confirmouHistorico: boolean }): Promise<number> {
  const db = obterClienteServidor();
  const { data: ativos, error } = await db
    .from("contracts")
    .select("id")
    .eq("company_id", EMPRESA_ID)
    .eq("tenant_id", tenantId)
    .eq("status", "active");
  if (error) throw new Error("Não foi possível carregar os contratos do locatário.");
  const ids = (ativos ?? []).map((c) => c.id);
  if (ids.length === 0) throw new Error("Este locatário não tem contrato ativo.");

  if (!confirmouHistorico) {
    const { data: pagas, error: erroPagas } = await db
      .from("monthly_entries")
      .select("id")
      .eq("company_id", EMPRESA_ID)
      .in("contract_id", ids)
      .or("paid_cents.gt.0,status.eq.paid,status.eq.partial")
      .limit(1);
    if (erroPagas) throw new Error("Não foi possível conferir as cobranças pagas.");
    if ((pagas ?? []).length > 0) {
      throw new Error("Algum contrato deste locatário tem cobranças pagas. Confirme que o histórico pode sair das telas para excluir.");
    }
  }

  for (const contratoId of ids) {
    await excluirVinculo({ contratoId, usuarioId, confirmouHistorico });
  }
  return ids.length;
}
