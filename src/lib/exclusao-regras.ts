// Exclusão definitiva (regra de 15/12/2026, CLAUDE.md). Lista fixa: só estas tabelas podem ser excluídas, e o destino vem daqui.
// Um registro só sai se nenhuma das tabelas em VINCULOS ainda apontar para ele.

export type Vinculo = { tabela: string; coluna: string };

/** Tabelas sem a coluna company_id. O filtro de empresa é pulado nelas; a ligação passa pela cobrança (monthly_entry_id). */
export const SEM_EMPRESA = new Set(["descontos_acrescimos_aplicacoes"]);

export const DESTINO_EXCLUSAO: Record<string, string> = {
  owners: "/locadores",
  tenants: "/locatarios",
  properties: "/imoveis",
  contracts: "/contratos",
  monthly_entries: "/cobranca",
};

export const VINCULOS: Record<string, Vinculo[]> = {
  owners: [
    { tabela: "properties", coluna: "owner_id" },
    { tabela: "tenants", coluna: "owner_id" },
    { tabela: "monthly_entries", coluna: "owner_id" },
    { tabela: "monthly_expense_items", coluna: "owner_id" },
    { tabela: "tenant_debts", coluna: "owner_id" },
    { tabela: "owner_repasses", coluna: "owner_id" },
    { tabela: "relatorio_fechamentos", coluna: "owner_id" },
    { tabela: "relatorio_observacoes", coluna: "owner_id" },
    { tabela: "relatorio_conferencias", coluna: "owner_id" },
    { tabela: "descontos_acrescimos", coluna: "locador_id" },
  ],
  tenants: [
    { tabela: "contracts", coluna: "tenant_id" },
    { tabela: "monthly_entries", coluna: "tenant_id" },
    { tabela: "tenant_debts", coluna: "tenant_id" },
    { tabela: "descontos_acrescimos", coluna: "locatario_id" },
    { tabela: "minutas_locatarios", coluna: "tenant_id" },
    { tabela: "minutas_arquivos", coluna: "tenant_id" },
  ],
  properties: [
    { tabela: "contracts", coluna: "property_id" },
    { tabela: "monthly_entries", coluna: "property_id" },
    { tabela: "monthly_expense_items", coluna: "property_id" },
    { tabela: "descontos_acrescimos", coluna: "imovel_id" },
  ],
  contracts: [
    { tabela: "contract_rent_changes", coluna: "contract_id" },
    { tabela: "monthly_entries", coluna: "contract_id" },
    { tabela: "descontos_acrescimos", coluna: "contrato_id" },
    { tabela: "financial_ledger_entries", coluna: "contract_id" },
  ],
  monthly_entries: [
    { tabela: "descontos_acrescimos_aplicacoes", coluna: "monthly_entry_id" },
    { tabela: "financial_ledger_entries", coluna: "monthly_entry_id" },
    { tabela: "pendency_receipts", coluna: "monthly_entry_id" },
  ],
};

/** Mensagem que diz o que impede a exclusão, ou null se nada impede. */
export function mensagemBloqueio(pendencias: { tabela: string; quantidade: number }[]): string | null {
  const achados = pendencias.filter((p) => p.quantidade > 0);
  if (achados.length === 0) return null;
  const lista = achados.map((p) => `${p.tabela} (${p.quantidade})`).join(", ");
  return `Não é possível excluir: ainda há registros ligados a ele: ${lista}. Exclua ou desvincule esses registros antes.`;
}
