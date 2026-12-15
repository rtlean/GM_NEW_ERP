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

async function lerEm(db: Db, tabela: string, coluna: string, valores: unknown[]): Promise<Linha[]> {
  if (valores.length === 0) return [];
  const { data, error } = await daEmpresa(db.from(tabela).select("*"), tabela).in(coluna, valores);
  if (error) throw new Error(`leitura de ${tabela}`);
  return (data ?? []) as Linha[];
}

async function apagarEm(db: Db, tabela: string, coluna: string, valores: unknown[]) {
  if (valores.length === 0) return;
  const { error } = await daEmpresa(db.from(tabela).delete(), tabela).in(coluna, valores);
  if (error) throw new Error(`exclusão em ${tabela}`);
}

async function gravarAuditoria(db: Db, usuarioId: number, entidade: string, id: number, acao: string, dados: unknown): Promise<boolean> {
  const evento = { company_id: EMPRESA_ID, user_id: usuarioId, entity: entidade, entity_id: id, action: acao, metadata: JSON.stringify({ dados }) };
  const primeira = await db.from("audit_events").insert(evento);
  if (!primeira.error) return true;
  const segunda = await db.from("audit_events").insert(evento);
  return !segunda.error;
}

/** Locatário: apaga contratos, cobranças, lançamentos, descontos, dívidas e minutas dele. Bloqueia se houver cobrança paga ou mês fechado. */
async function excluirLocatarioEmCascata(id: number, usuarioId: number): Promise<{ erro: string } | { ok: true }> {
  const db = obterClienteServidor() as unknown as Db;
  const { data: locatario, error: erroLocatario } = await db.from("tenants").select("*").eq("company_id", EMPRESA_ID).eq("id", id).maybeSingle();
  if (erroLocatario) return { erro: "Não foi possível carregar o locatário." };
  if (!locatario) return { erro: "Registro não encontrado." };

  let apagados: Record<string, Linha[]> = { tenants: [locatario as Linha] };
  try {
    const contratos = await lerEm(db, "contracts", "tenant_id", [id]);
    const idsContratos = contratos.map((c) => c.id);
    const cobrancas = await lerEm(db, "monthly_entries", "tenant_id", [id]);
    if (cobrancas.some((c) => Number(c.paid_cents) > 0)) return { erro: "Este locatário tem cobrança com valor pago. Ela não pode ser excluída." };
    const meses = new Set(cobrancas.map((c) => `${c.owner_id}|${c.competence}`));
    for (const m of meses) {
      const [ownerId, competencia] = m.split("|");
      if (await buscarFechamentoAberto(Number(ownerId), competencia)) return { erro: "Há cobrança deste locatário em mês fechado. Ela não pode ser excluída." };
    }

    const idsCobrancas = cobrancas.map((c) => c.id);
    const lancamentos = [
      ...(await lerEm(db, "financial_ledger_entries", "monthly_entry_id", idsCobrancas)),
      ...(await lerEm(db, "financial_ledger_entries", "contract_id", idsContratos)),
    ];
    const lancamentosUnicos = [...new Map(lancamentos.map((l) => [l.id, l])).values()];
    const descontos = [
      ...(await lerEm(db, "descontos_acrescimos", "locatario_id", [id])),
      ...(await lerEm(db, "descontos_acrescimos", "contrato_id", idsContratos)),
    ];
    const descontosUnicos = [...new Map(descontos.map((d) => [d.id, d])).values()];
    const dividas = await lerEm(db, "tenant_debts", "tenant_id", [id]);
    apagados = {
      tenants: [locatario as Linha],
      contracts: contratos,
      monthly_entries: cobrancas,
      financial_ledger_entries: lancamentosUnicos,
      pendency_receipts: await lerEm(db, "pendency_receipts", "monthly_entry_id", idsCobrancas),
      descontos_acrescimos_aplicacoes: await lerEm(db, "descontos_acrescimos_aplicacoes", "monthly_entry_id", idsCobrancas),
      contract_rent_changes: await lerEm(db, "contract_rent_changes", "contract_id", idsContratos),
      descontos_acrescimos: descontosUnicos,
      tenant_debts: dividas,
      tenant_debt_payments: await lerEm(db, "tenant_debt_payments", "debt_id", dividas.map((d) => d.id)),
      tenant_owners: await lerEm(db, "tenant_owners", "tenant_id", [id]),
      minutas_arquivos: await lerEm(db, "minutas_arquivos", "tenant_id", [id]),
      minutas_locatarios: await lerEm(db, "minutas_locatarios", "tenant_id", [id]),
    };

    // Ordem: primeiro o que aponta para outros, depois o próprio locatário.
    await apagarEm(db, "financial_ledger_entries", "id", lancamentosUnicos.map((l) => l.id));
    await apagarEm(db, "pendency_receipts", "monthly_entry_id", idsCobrancas);
    await apagarEm(db, "descontos_acrescimos_aplicacoes", "monthly_entry_id", idsCobrancas);
    await apagarEm(db, "monthly_entries", "id", idsCobrancas);
    await apagarEm(db, "contract_rent_changes", "contract_id", idsContratos);
    await apagarEm(db, "descontos_acrescimos", "id", descontosUnicos.map((d) => d.id));
    await apagarEm(db, "tenant_debt_payments", "debt_id", dividas.map((d) => d.id));
    await apagarEm(db, "tenant_debts", "id", dividas.map((d) => d.id));
    await apagarEm(db, "tenant_owners", "tenant_id", [id]);
    await apagarEm(db, "minutas_arquivos", "tenant_id", [id]);
    await apagarEm(db, "minutas_locatarios", "tenant_id", [id]);
    await apagarEm(db, "contracts", "id", idsContratos);
    await apagarEm(db, "tenants", "id", [id]);

    const ok = await gravarAuditoria(db, usuarioId, "tenants", id, "record.deleted", apagados);
    return ok ? { ok: true } : { erro: "Excluído, mas não foi possível registrar na auditoria. Avise o dono do projeto." };
  } catch {
    // Sem transação no cliente: se parou no meio, guarda os dados para recuperar e avisa.
    await gravarAuditoria(db, usuarioId, "tenants", id, "record.delete_failed", apagados);
    return { erro: "A exclusão parou no meio e pode ter apagado parte dos dados. Avise o dono do projeto antes de tentar de novo." };
  }
}
