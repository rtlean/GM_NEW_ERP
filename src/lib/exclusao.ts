import "server-only";
import { obterClienteServidor } from "./supabase/server";
import { buscarFechamentoAberto } from "./fechamento-guarda";
import { SEM_EMPRESA, VINCULOS, mensagemBloqueio } from "./exclusao-regras";

// Filtra pela empresa, exceto nas tabelas que não têm essa coluna.
const daEmpresa = (q: any, tabela: string) => (SEM_EMPRESA.has(tabela) ? q : q.eq("company_id", EMPRESA_ID)); // eslint-disable-line @typescript-eslint/no-explicit-any

const EMPRESA_ID = 1;
type Linha = Record<string, unknown>;
// Cliente sem tipo por tabela: o nome da tabela vem sempre da lista fixa de exclusao-regras.
type Db = { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Apaga de vez um registro da lista permitida. Locatário apaga junto tudo que é dele (em cascata). Grava auditoria com os dados apagados. Só admin chega aqui. */
export async function excluirDefinitivo(tabela: string, id: number, usuarioId: number): Promise<{ erro: string } | { ok: true }> {
  if (tabela === "tenants") return excluirLocatarioEmCascata(id, usuarioId);
  const vinculos = VINCULOS[tabela];
  if (!vinculos) return { erro: "Tabela não permitida para exclusão." };

  const db = obterClienteServidor() as unknown as Db;
  const { data: linha, error: erroLinha } = await db.from(tabela).select("*").eq("company_id", EMPRESA_ID).eq("id", id).maybeSingle();
  if (erroLinha) return { erro: "Não foi possível carregar o registro." };
  if (!linha) return { erro: "Registro não encontrado." };

  const pendencias: { tabela: string; quantidade: number }[] = [];
  for (const v of vinculos) {
    const { count, error } = await daEmpresa(db.from(v.tabela).select("id", { count: "exact", head: true }), v.tabela).eq(v.coluna, id);
    if (error) return { erro: "Não foi possível verificar os vínculos. Nada foi apagado." };
    pendencias.push({ tabela: v.tabela, quantidade: count ?? 0 });
  }
  const bloqueio = mensagemBloqueio(pendencias);
  if (bloqueio) return { erro: bloqueio };

  const dados = linha as Linha;
  if (tabela === "monthly_entries" && Number(dados.paid_cents) > 0) return { erro: "Esta cobrança tem valor pago. Ela não pode ser excluída." };
  if (typeof dados.owner_id === "number" && typeof dados.competence === "string" && (await buscarFechamentoAberto(dados.owner_id, dados.competence))) {
    return { erro: "O mês deste registro está fechado. Ele não pode ser excluído." };
  }

  const { error: erroApagar } = await db.from(tabela).delete().eq("company_id", EMPRESA_ID).eq("id", id);
  if (erroApagar) return { erro: "Não foi possível excluir. Nada foi apagado." };

  const ok = await gravarAuditoria(db, usuarioId, tabela, id, "record.deleted", { [tabela]: [dados] });
  return ok ? { ok: true } : { erro: "Excluído, mas não foi possível registrar na auditoria. Avise o dono do projeto." };
}

async function gravarAuditoria(db: Db, usuarioId: number, entidade: string, id: number, acao: string, dados: unknown): Promise<boolean> {
  const evento = { company_id: EMPRESA_ID, user_id: usuarioId, entity: entidade, entity_id: id, action: acao, metadata: JSON.stringify({ dados }) };
  const primeira = await db.from("audit_events").insert(evento);
  if (!primeira.error) return true;
  const segunda = await db.from("audit_events").insert(evento);
  return !segunda.error;
}

/**
 * Locatário: apaga contratos, documentos, cobranças, lançamentos, descontos, dívidas e minutas dele, e grava a auditoria.
 * Tudo numa transação no banco (função excluir_locatario_cascata): ou apaga tudo, ou nada. Bloqueia se houver cobrança paga ou mês fechado.
 */
async function excluirLocatarioEmCascata(id: number, usuarioId: number): Promise<{ erro: string } | { ok: true }> {
  const { data, error } = await obterClienteServidor().rpc("excluir_locatario_cascata", { p_tenant_id: id, p_usuario_id: usuarioId });
  if (error) return { erro: "Não foi possível excluir o locatário. Nada foi apagado. Tente de novo." };
  const resultado = data as { erro?: string; ok?: boolean } | null;
  if (resultado?.erro) return { erro: resultado.erro };
  return resultado?.ok ? { ok: true } : { erro: "Não foi possível confirmar a exclusão. Confira o locatário antes de tentar de novo." };
}
