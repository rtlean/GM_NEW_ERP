// Fechamento do relatório mensal por locador (dez/2026). Este módulo só lê e bloqueia; não importa o relatório,
// para que lançamentos, cobranças e relatório possam usá-lo sem dependência circular.
import { obterClienteServidor } from "./supabase/server";
import { competenciaParaTexto } from "./lancamentos-regras";

const EMPRESA_ID = 1;

export type FechamentoAberto = { fechadoEm: string; snapshot: unknown };

/** Fechamento ativo (não reaberto) do locador na competência, ou null. */
export async function buscarFechamentoAberto(ownerId: number, competencia: string): Promise<FechamentoAberto | null> {
  const { data, error } = await obterClienteServidor()
    .from("relatorio_fechamentos")
    .select("closed_at, snapshot")
    .eq("company_id", EMPRESA_ID)
    .eq("owner_id", ownerId)
    .eq("competence", competencia)
    .is("reopened_at", null)
    .maybeSingle();
  if (error) throw new Error("Não foi possível verificar o fechamento do relatório.");
  return data ? { fechadoEm: data.closed_at, snapshot: data.snapshot } : null;
}

/** Lança erro se o mês do locador estiver fechado. Usar antes de alterar lançamento. */
export async function exigirRelatorioAberto(ownerId: number, competencia: string): Promise<void> {
  if (await buscarFechamentoAberto(ownerId, competencia)) {
    throw new Error(`O relatório de ${competenciaParaTexto(competencia)} deste locador está fechado. Só o administrador pode reabrir.`);
  }
}

/** Ids dos locadores com o mês fechado. Usado pela geração de cobranças. */
export async function locadoresFechados(competencia: string): Promise<Set<number>> {
  const { data, error } = await obterClienteServidor()
    .from("relatorio_fechamentos")
    .select("owner_id")
    .eq("company_id", EMPRESA_ID)
    .eq("competence", competencia)
    .is("reopened_at", null);
  if (error) throw new Error("Não foi possível verificar os fechamentos do mês.");
  return new Set((data ?? []).map((r) => r.owner_id));
}
