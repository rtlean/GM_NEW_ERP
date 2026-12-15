import { BuscaNaLista } from "@/components/busca/BuscaNaLista";
import { exigirAcesso } from "@/lib/acesso";
import { competenciaAtual } from "@/lib/contratos-aluguel-regras";
import { competenciaParaTexto, competenciaValida } from "@/lib/lancamentos-regras";
import { FormularioGerar } from "@/components/cobranca/FormularioGerar";
import { BotaoGerarCobranca } from "@/components/cobranca/BotaoGerarCobranca";
import { FormularioCobranca } from "@/components/cobranca/FormularioCobranca";
import { BotaoExcluirDefinitivo } from "@/components/exclusao/BotaoExcluirDefinitivo";
import { cobrancasDoLocadorNaCompetencia } from "@/lib/cobrancas";
import { listarContratosAtivosNaCompetencia } from "@/lib/contratos";
import { listarImoveisParaSelecao } from "@/lib/imoveis";
import { listarLocadoresParaPainel } from "@/lib/locadores";
import { listarContatosDeLocatarios } from "@/lib/locatarios";
import { rotuloStatus } from "@/lib/relatorio-regras";
import { formatarReais } from "@/lib/dinheiro";

// Tela Cobranças (US-4.1): gerar o aluguel do mês. A tela de atrasos (US-4.3) vem depois.
export const dynamic = "force-dynamic";

export default async function PaginaCobranca({ searchParams }: { searchParams: Promise<{ comp?: string }> }) {
  await exigirAcesso("cobranca");
  const { comp } = await searchParams;
  const competencia = comp && competenciaValida(comp) ? comp : competenciaAtual();
  const [locadores, imoveis, contratos] = await Promise.all([listarLocadoresParaPainel(), listarImoveisParaSelecao(), listarContratosAtivosNaCompetencia(competencia)]);
  const cobrancasPorLocador = await Promise.all(locadores.map((l) => cobrancasDoLocadorNaCompetencia(l.id, competencia)));
  const imovelPorId = new Map(imoveis.map((i) => [i.id, i]));
  const contratosComLocador = contratos.filter((c) => c.tenantId !== null && c.propertyId !== null);
  const idsLocatarios = [...new Set([...contratosComLocador.map((c) => c.tenantId as number), ...cobrancasPorLocador.flat().map((c) => c.tenantId ?? 0)])];
  const nomes = await listarContatosDeLocatarios(idsLocatarios.filter((id) => id > 0));

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[32px] font-extrabold leading-tight tracking-tight text-navy">Cobranças</h1>
          <p className="text-muted">Gere o aluguel de cada contrato ativo para a competência.</p>
        </div>
        <form className="flex flex-col gap-1 font-semibold">
          <label htmlFor="comp">Competência</label>
          <div className="flex gap-2">
            <input id="comp" type="month" name="comp" defaultValue={competencia} className="min-h-11 rounded-[10px] border border-[#A9B4C6] bg-white px-3" />
            <button type="submit" className="min-h-11 rounded-[10px] border border-[#A9B4C6] bg-white px-3 text-[14px] font-medium">Ver mês</button>
          </div>
        </form>
      </header>

      <section className="flex flex-col gap-4 rounded-2xl border border-[#E8ECF3] bg-white p-5 shadow-[0_8px_24px_rgba(0,35,86,.06)]">
        <h2 className="text-[18px] font-bold text-navy">Gerar cobranças de {competenciaParaTexto(competencia)}</h2>
        <p className="text-muted">
          Cria uma cobrança por contrato ativo que ainda não tem cobrança neste mês. Vencimento dia 10. Cobranças que já existem não são alteradas nem
          duplicadas.
        </p>
        <FormularioGerar key={competencia} competencia={competencia} />
      </section>

      <BuscaNaLista placeholder="Buscar locador ou locatário pelo nome" className="flex flex-col gap-4" listaClassName="flex flex-col gap-4">
        {locadores.map((locador, i) => {
          const cobrancas = cobrancasPorLocador[i];
          const cobrancaDoContrato = new Map(cobrancas.map((c) => [c.contratoId, c]));
          const contratosDoLocador = contratosComLocador.filter((c) => imovelPorId.get(c.propertyId as number)?.ownerId === locador.id);
          const linhas = [
            ...cobrancas.map((c) => ({ contratoId: c.contratoId, tenantId: c.tenantId, propertyId: c.propertyId, cobranca: c })),
            ...contratosDoLocador
              .filter((c) => !cobrancaDoContrato.has(c.id))
              .map((c) => ({ contratoId: c.id, tenantId: c.tenantId, propertyId: c.propertyId, cobranca: null })),
          ];
          return (
            <details key={locador.id} data-grupo open className="rounded-2xl border border-[#E8ECF3] bg-white p-4 shadow-[0_8px_24px_rgba(0,35,86,.06)]">
              <summary className="cursor-pointer text-[18px] font-bold text-navy">
                {locador.nome} <span className="text-[14px] font-normal text-muted">· {linhas.length} locatário(s)</span>
              </summary>
              {linhas.length === 0 ? <p className="mt-3 text-muted">Nenhum contrato ativo neste locador.</p> : null}
              <ul className="mt-3 flex flex-col gap-3">
                {linhas.map((l) => {
                  const imovel = l.propertyId !== null ? imovelPorId.get(l.propertyId) : undefined;
                  const nome = l.tenantId !== null ? nomes.get(l.tenantId)?.nome ?? `Locatário ${l.tenantId}` : "—";
                  return (
                    <li key={l.contratoId} data-busca={`${nome} ${imovel?.codigo ?? ""} ${locador.nome}`} className="rounded-xl border border-[#E8ECF3] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-navy">{nome}</div>
                          <div className="text-[13px] text-muted">
                            {imovel ? `${imovel.codigo ?? ""}${imovel.tipo ? ` · ${imovel.tipo}` : ""}` : "—"}
                            {l.cobranca ? ` · Vencimento ${l.cobranca.vencimento ? l.cobranca.vencimento.slice(0, 10).split("-").reverse().join("/") : "—"} · ${rotuloStatus(l.cobranca.status)} · Pago ${formatarReais(l.cobranca.pagoCentavos)} · Pendente ${formatarReais(l.cobranca.pendenciaCentavos)}` : " · Sem cobrança neste mês"}
                          </div>
                        </div>
                        {l.cobranca ? null : <BotaoGerarCobranca contratoId={l.contratoId} ownerId={locador.id} competencia={competencia} />}
                      </div>
                      {l.cobranca ? (
                        <details className="mt-2">
                          <summary className="cursor-pointer text-[14px] font-semibold text-navy">Editar vencimento, pagamento e status</summary>
                          <div className="mt-2">
                            <FormularioCobranca
                              cobranca={{
                                id: l.cobranca.id,
                                vencimento: l.cobranca.vencimento?.slice(0, 10) ?? null,
                                dataPagamento: l.cobranca.dataPagamento?.slice(0, 10) ?? null,
                                pagoCentavos: l.cobranca.pagoCentavos,
                                totalCentavos: l.cobranca.aluguelCentavos + l.cobranca.chargesCents,
                                status: l.cobranca.status,
                              }}
                            />
                            <div className="mt-3">
                              <BotaoExcluirDefinitivo tabela="monthly_entries" id={l.cobranca.id} rotulo="Excluir cobrança" pergunta="Excluir esta cobrança?" />
                            </div>
                          </div>
                        </details>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </details>
          );
        })}
      </BuscaNaLista>
    </div>
  );
}
