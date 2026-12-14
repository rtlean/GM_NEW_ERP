import Link from "next/link";
import { exigirAcesso } from "@/lib/acesso";
import { competenciaAtual } from "@/lib/contratos-aluguel-regras";
import { competenciaValida, competenciaParaTexto } from "@/lib/lancamentos-regras";
import { listarLocadoresDoRelatorio, montarRelatorio } from "@/lib/relatorio";
import { perfilAtual } from "@/lib/acesso";
import { alterarConferenciaAction, fecharRelatorioAction, reabrirRelatorioAction, salvarObservacoesAction } from "./actions";
import { dataHoraTexto, podeMarcarConferencia, podeReabrirRelatorio } from "@/lib/relatorio-regras";
import { RelatorioFolha } from "@/components/relatorio/RelatorioFolha";
import { BotaoImprimir } from "@/components/relatorio/BotaoImprimir";
import { formatarReais } from "@/lib/dinheiro";

// Relatório mensal (US-5.1 a 5.3), layout do design RelatorioMensal.dc.html.
export const dynamic = "force-dynamic";

export default async function PaginaRelatorio({ searchParams }: { searchParams: Promise<{ comp?: string; dono?: string }> }) {
  await exigirAcesso("relatorio");
  const { comp, dono } = await searchParams;
  const competencia = comp && competenciaValida(comp) ? comp : competenciaAtual();
  const locadores = await listarLocadoresDoRelatorio();
  const escolhido = Number(dono) || locadores[0]?.id;
  const relatorio = escolhido ? await montarRelatorio(escolhido, competencia) : null;
  const perfil = await perfilAtual();
  const podeConferir = podeMarcarConferencia(perfil);
  const podeReabrir = podeReabrirRelatorio(perfil);
  const conferencia = relatorio?.conferencia;
  const nomeArquivo = relatorio ? `Relatorio_${relatorio.locador.nome.replace(/[^\p{L}\p{N}]+/gu, "_")}_${competencia}` : "Relatorio";

  return (
    <div className="flex flex-col gap-5">
      <header className="no-print flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[32px] font-extrabold leading-tight tracking-tight text-navy">Relatório mensal</h1>
          <p className="text-muted">Relatório por locador, pronto para conferir, baixar e enviar.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <form className="flex flex-col gap-1 font-semibold">
            <label htmlFor="comp">Competência</label>
            <div className="flex gap-2">
              <input id="comp" type="month" name="comp" defaultValue={competencia} className="min-h-11 rounded-[10px] border border-[#A9B4C6] bg-white px-3" />
              {escolhido ? <input type="hidden" name="dono" value={escolhido} /> : null}
              <button type="submit" className="min-h-11 rounded-[10px] border border-[#A9B4C6] bg-white px-3 text-[14px] font-medium">Ver mês</button>
            </div>
          </form>
          {relatorio && escolhido ? (
            <form action={alterarConferenciaAction} className="no-print flex items-center gap-2 text-[14px]">
              <span className="font-semibold text-navy">
                {conferencia?.conferido
                  ? `Conferido${conferencia.conferidoPor ? ` por ${conferencia.conferidoPor}` : ""}${conferencia.conferidoEm ? ` em ${dataHoraTexto(conferencia.conferidoEm)}` : ""}`
                  : "Não conferido"}
              </span>
              {podeConferir ? (
                <>
                  <input type="hidden" name="ownerId" value={escolhido} />
                  <input type="hidden" name="competencia" value={competencia} />
                  <button name="conferido" value={conferencia?.conferido ? "nao" : "sim"} className="min-h-11 rounded-[10px] border border-[#A9B4C6] bg-white px-3 font-semibold text-navy">
                    {conferencia?.conferido ? "Desmarcar conferido" : "Marcar como conferido"}
                  </button>
                </>
              ) : null}
            </form>
          ) : null}
          {relatorio && escolhido ? (
            <form className="no-print flex items-center gap-2 text-[14px]">
              <span className="font-semibold text-navy">
                {relatorio.fechamento ? `Fechado em ${dataHoraTexto(relatorio.fechamento.fechadoEm)}` : "Aberto"}
              </span>
              <input type="hidden" name="ownerId" value={escolhido} />
              <input type="hidden" name="competencia" value={competencia} />
              {relatorio.fechamento ? (
                podeReabrir ? (
                  <button formAction={reabrirRelatorioAction} className="min-h-11 rounded-[10px] border border-[#A9B4C6] bg-white px-3 font-semibold text-navy">Reabrir mês</button>
                ) : null
              ) : (
                <button formAction={fecharRelatorioAction} className="min-h-11 rounded-[10px] bg-navy px-3 font-semibold text-white">Fechar competência</button>
              )}
            </form>
          ) : null}
          {relatorio ? (
            <>
              <BotaoImprimir nomeArquivo={nomeArquivo} />
            </>
          ) : null}
        </div>
      </header>

      {relatorio && escolhido ? (
        <form action={salvarObservacoesAction} className="no-print flex flex-col gap-2 rounded-2xl bg-white p-4">
          <label htmlFor="observacoes" className="font-semibold text-navy">Observações do mês (aparecem no PDF)</label>
          <textarea id="observacoes" name="texto" defaultValue={relatorio.observacoes} maxLength={2000} rows={4} readOnly={!!relatorio.fechamento} className="rounded-[10px] border border-[#A9B4C6] p-2 text-[14px]" />
          <input type="hidden" name="ownerId" value={escolhido} />
          <input type="hidden" name="competencia" value={competencia} />
          {relatorio.fechamento ? (
            <p className="text-[13px] text-muted">Mês fechado: as observações ficam travadas. Só o administrador pode reabrir.</p>
          ) : (
            <button className="min-h-11 self-start rounded-[10px] bg-navy px-3 font-semibold text-white">Salvar observações</button>
          )}
        </form>
      ) : null}

      <div className="flex flex-wrap items-start gap-4">
        <nav aria-label="Locadores" className="no-print flex max-h-[1000px] min-w-[240px] flex-1 flex-col gap-1.5 overflow-y-auto">
          {locadores.length === 0 ? <p className="text-muted">Nenhum locador cadastrado.</p> : null}
          {locadores.map((l) => {
            const ativo = l.id === escolhido;
            return (
              <Link key={l.id} href={`/relatorio?comp=${competencia}&dono=${l.id}`} aria-current={ativo ? "page" : undefined} className={`min-h-12 rounded-xl border-2 bg-white px-3 py-2 text-[14px] font-semibold text-navy ${ativo ? "border-navy" : "border-[#E8ECF3]"}`}>
                {l.nome}
              </Link>
            );
          })}
        </nav>
        <section aria-label="Prévia do PDF" className="min-w-0 flex-[999_1_640px] overflow-x-auto rounded-2xl bg-[#E8EDF6] p-4">
          {relatorio ? (
            <div id="area-pdf" className="mx-auto w-[1123px] max-w-full rounded-lg bg-white shadow-[0_8px_24px_rgba(0,35,86,.06)]">
              <RelatorioFolha r={relatorio} />
            </div>
          ) : (
            <p className="text-muted">Escolha um locador para ver o relatório.</p>
          )}
        </section>
      </div>
      {relatorio ? <p className="no-print text-[13px] text-muted">Total a repassar: <strong className="tabular-nums">{formatarReais(relatorio.resumo.totalAPagar)}</strong></p> : null}
    </div>
  );
}
