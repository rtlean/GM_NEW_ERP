import "server-only";
import { obterClienteServidor } from "./supabase/server";
import { buscarFechamentoAberto } from "./fechamento-guarda";
import { VINCULOS, mensagemBloqueio } from "./exclusao-regras";

const EMPRESA_ID = 1;

/** Apaga de vez um registro da lista permitida, se nada depender dele. Grava auditoria com os dados apagados. Só admin chega aqui. */
export async function excluirDefinitivo(tabela: string, id: number, usuarioId: number): Promise<{ erro: string } | { ok: true }> {
  const vinculos = VINCULOS[tabela];
  if (!vinculos) return { erro: "Tabela não permitida para exclusão." };

  // A tabela vem sempre da lista fixa de exclusao-regras, então a consulta sem tipo por tabela é segura aqui.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = obterClienteServidor() as unknown as { from: (t: string) => any };
  const { data: linha, error: erroLinha } = await db.from(tabela).select("*").eq("company_id", EMPRESA_ID).eq("id", id).maybeSingle();
  if (erroLinha) return { erro: "Não foi possível carregar o registro." };
  if (!linha) return { erro: "Registro não encontrado." };

  const pendencias: { tabela: string; quantidade: number }[] = [];
  for (const v of vinculos) {
    const { count, error } = await db.from(v.tabela).select("id", { count: "exact", head: true }).eq("company_id", EMPRESA_ID).eq(v.coluna, id);
    if (error) return { erro: "Não foi possível verificar os vínculos. Nada foi apagado." };
    pendencias.push({ tabela: v.tabela, quantidade: count ?? 0 });
  }
  const bloqueio = mensagemBloqueio(pendencias);
  if (bloqueio) return { erro: bloqueio };

  // Cobrança com pagamento registrado é histórico de dinheiro recebido.
  const dados = linha as Record<string, unknown>;
  if (tabela === "monthly_entries" && Number(dados.paid_cents) > 0) return { erro: "Esta cobrança tem valor pago. Ela não pode ser excluída." };
  // Mês fechado não muda.
  if (typeof dados.owner_id === "number" && typeof dados.competence === "string" && (await buscarFechamentoAberto(dados.owner_id, dados.competence))) {
    return { erro: "O mês deste registro está fechado. Ele não pode ser excluído." };
  }

  const { error: erroApagar } = await db.from(tabela).delete().eq("company_id", EMPRESA_ID).eq("id", id);
  if (erroApagar) return { erro: "Não foi possível excluir. Nada foi apagado." };

  // Auditoria com os dados apagados. Se falhar, o registro já saiu: avisa para registrar à mão.
  const evento = { company_id: EMPRESA_ID, user_id: usuarioId, entity: tabela, entity_id: id, action: "record.deleted", metadata: JSON.stringify({ dados }) };
  const primeira = await db.from("audit_events").insert(evento);
  if (primeira.error) {
    const segunda = await db.from("audit_events").insert(evento);
    if (segunda.error) return { erro: "Excluído, mas não foi possível registrar na auditoria. Avise o dono do projeto." };
  }
  return { ok: true };
}
