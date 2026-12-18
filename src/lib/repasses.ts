import "server-only";
import { obterClienteServidor } from "./supabase/server";
import { listarLocadoresParaPainel } from "./locadores";
import { buscarLocadorParaEdicao } from "./locadores-cadastro";
import { resumoRepasseLocador } from "./relatorio";
import { podeLiberar, TAXA_PADRAO_BPS } from "./repasses-regras";

// Repasse manual ao locador (US-4.8). Grava em owner_repasses. Não envia Pix nem TED.
// Nunca apaga nem altera linha antiga. Um repasse por locador e competência.
// Toda consulta filtra company_id = 1.

const EMPRESA_ID = 1;

export type LinhaRepasse = {
  ownerId: number;
  nome: string;
  recebidoCentavos: number;
  aluguelPagoCentavos: number;
  taxaCentavos: number;
  taxaBps: number;
  despesasCentavos: number;
  repasseCentavos: number;
  liberadoEm: string | null;
  liberadoCentavos: number | null;
};

/** Repasses da competência: um por locador com movimento (recebido, despesa ou repasse já feito). Usa a mesma conta do relatório. */
export async function listarRepasses(competencia: string): Promise<LinhaRepasse[]> {
  const [locadores, liberados] = await Promise.all([listarLocadoresParaPainel(), repassesFeitos(competencia)]);
  const resumos = await Promise.all(locadores.map((l) => resumoRepasseLocador(l.id, competencia, l.taxaBps ?? TAXA_PADRAO_BPS)));
  return locadores
    .map((l, i) => {
      const resumo = resumos[i];
      const feito = liberados.get(l.id);
      return {
        ownerId: l.id,
        nome: l.nome,
        recebidoCentavos: resumo?.totalArrecadado ?? 0,
        aluguelPagoCentavos: resumo?.totalPagoAluguel ?? 0,
        taxaCentavos: resumo?.totalTaxas ?? 0,
        taxaBps: l.taxaBps ?? TAXA_PADRAO_BPS,
        despesasCentavos: resumo?.totalDespesasDoLocador ?? 0,
        repasseCentavos: resumo?.totalAPagar ?? 0,
        liberadoEm: feito?.data ?? null,
        liberadoCentavos: feito?.valor ?? null,
      };
    })
    // Crédito do locador entra no recebido (US-4.11): locador só com crédito também aparece.
    .filter((l) => l.recebidoCentavos > 0 || l.despesasCentavos !== 0 || l.liberadoEm !== null)
    .sort((a, b) => a.nome.localeCompare(b.nome));
}

async function repassesFeitos(competencia: string): Promise<Map<number, { data: string; valor: number }>> {
  const { data, error } = await obterClienteServidor()
    .from("owner_repasses")
    .select("owner_id, repass_date, amount_cents")
    .eq("company_id", EMPRESA_ID)
    .eq("competence", competencia)
    .is("cancelled_at", null)
    .order("repass_date", { ascending: true });
  if (error) throw new Error("Não foi possível carregar os repasses.");
  const mapa = new Map<number, { data: string; valor: number }>();
  for (const r of data ?? []) {
    if (!mapa.has(r.owner_id)) mapa.set(r.owner_id, { data: r.repass_date, valor: r.amount_cents });
  }
  return mapa;
}

async function jaTemRepasse(ownerId: number, competencia: string): Promise<boolean> {
  const { count, error } = await obterClienteServidor()
    .from("owner_repasses")
    .select("id", { count: "exact", head: true })
    .eq("company_id", EMPRESA_ID)
    .eq("owner_id", ownerId)
    .eq("competence", competencia)
    .is("cancelled_at", null);
  if (error) throw new Error("Não foi possível verificar os repasses. Nada foi gravado.");
  return (count ?? 0) > 0;
}

export type ResultadoLiberar = { ok: true; repasseCentavos: number } | { ok: false; erro: string };

/** Libera o repasse do locador na competência. Recalcula no servidor e grava data, valor, taxa e dados bancários do momento. */
export async function liberarRepasse(params: { ownerId: number; competencia: string; hoje: string; usuarioId: number }): Promise<ResultadoLiberar> {
  const { ownerId, competencia, hoje, usuarioId } = params;
  // Calcula só este locador (antes montava o mês de todos e a liberação levava segundos, o que permitia
  // um segundo clique passar pela checagem e gravar repasse em dobro, como em 14/12/2026).
  const locador = await buscarLocadorParaEdicao(ownerId);
  if (!locador) return { ok: false, erro: "Locador não encontrado." };
  const resumo = await resumoRepasseLocador(ownerId, competencia, locador.admin_fee_percent_basis_points ?? TAXA_PADRAO_BPS);
  const calc = { repasseCentavos: resumo.totalAPagar, taxaCentavos: resumo.totalTaxas };

  // Checagem para a mensagem clara; quem impede dois cliques simultâneos é o índice único do banco (owner_repasses_ativo_unico).
  const pode = podeLiberar(calc.repasseCentavos, await jaTemRepasse(ownerId, competencia));
  if (!pode.ok) return pode;

  const { error } = await obterClienteServidor().from("owner_repasses").insert({
    company_id: EMPRESA_ID,
    owner_id: ownerId,
    competence: competencia,
    repass_date: hoje,
    amount_cents: calc.repasseCentavos,
    admin_fee_cents: calc.taxaCentavos,
    repass_method: locador.preferred_repass_method,
    pix_type_snapshot: locador.pix_type,
    pix_key_snapshot: locador.pix_key,
    bank_name_snapshot: locador.bank_name,
    bank_code_snapshot: locador.bank_code,
    agency_snapshot: locador.bank_agency,
    account_snapshot: locador.bank_account,
    digit_snapshot: locador.bank_account_digit,
    account_type_snapshot: locador.account_type,
    beneficiary_snapshot: locador.full_name,
    document_snapshot: locador.document,
    registered_by: usuarioId,
  });
  if (error?.code === "23505") return { ok: false, erro: "Este locador já tem repasse nesta competência." };
  if (error) return { ok: false, erro: "Não foi possível registrar o repasse. Tente de novo." };

  const evento = {
    company_id: EMPRESA_ID,
    user_id: usuarioId,
    entity: "owner",
    entity_id: ownerId,
    action: "repass.released",
    metadata: JSON.stringify({ competencia, valorCentavos: calc.repasseCentavos, taxaCentavos: calc.taxaCentavos, data: hoje }),
  };
  // Se a auditoria falhar duas vezes, o repasse fica gravado. Nada é apagado.
  const primeira = await obterClienteServidor().from("audit_events").insert(evento);
  if (primeira.error) await obterClienteServidor().from("audit_events").insert(evento);

  return { ok: true, repasseCentavos: calc.repasseCentavos };
}
