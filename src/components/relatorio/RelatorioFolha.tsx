import type { ReactNode } from "react";
import { formatarReais } from "@/lib/dinheiro";
import { cidadeComUf, formatarDocumento, rotuloStatus, type LinhaLocatario, type LinhaRateio } from "@/lib/relatorio-regras";
import type { DesempenhoLocador, RelatorioLocador } from "@/lib/relatorio";

// Folha do relatório (PDF), em páginas A4 paisagem (1123 x 794 px), com o conteúdo distribuído para aproveitar cada página.
// Página 1: locatários e totais. Página 2: rateio e pendências. Página 3: resumo, despesas, conta de repasse e desempenho.
// Não mostra quem conferiu o relatório: isso fica só na tela de controle.
export function RelatorioFolha({ r }: { r: RelatorioLocador }) {
  const mes = competenciaTexto(r.competencia);
  const multas = r.linhas.reduce((s, l) => s + (l.boletoCentavos - l.aluguelCentavos), 0);
  const somaRateio = (k: keyof Pick<LinhaRateio, "aguaCentavos" | "luzCentavos" | "limpezaCentavos" | "outrasCentavos">) => r.rateio.reduce((s, x) => s + x[k], 0);
  const totalPintura = r.linhas.reduce((s, l) => s + l.pinturaCentavos, 0);
  const totalPagoAluguel = r.linhas.reduce((s, l) => s + l.pagoAluguelCentavos, 0);
  const totalValorTotal = r.linhas.reduce((s, l) => s + l.totalCentavos, 0);

  return (
    <div className="area-impressao">
      <style>{ESTILO_FOLHA}</style>

      {paginasDeLocatarios(r.linhas).map((grupo, i, todos) => {
        const ultima = i === todos.length - 1;
        return (
          <section className="pagina" key={i}>
            <Cabecalho r={r} comFaixa mesExtenso={mesExtenso(r.competencia)} />
            <Tabela
              titulo="Locatários"
              larguras={["3%", "15%", "11%", "6%", "6%", "5%", "5%", "5%", "5%", "5%", "6.5%", "5%", "6%", "6%", "6%", "6%"]}
              colunas={["Nº", "Locatário", "Imóvel", "R$ locação", "Vencimento", "Status", "Seguro imóvel", "Seguro fiança", "Taxa de pintura", "R$ pendência", "Data pagamento", "Total taxas", "Pago aluguel", "R$ total", "Total", "R$ boleto"]}
              linhas={grupo.map((l) => [
                l.numero, <LocatarioCelula key="loc" nome={l.locatario} documento={l.locatarioDocumento} />, l.imovel, dinheiro(l.aluguelCentavos), data(l.vencimento), rotuloStatus(l.status),
                dinheiro(l.seguroImovelCentavos), dinheiro(l.seguroFiancaCentavos), dinheiro(l.pinturaCentavos), dinheiro(l.pendenciaCentavos),
                data(l.dataPagamento), dinheiro(l.taxaCentavos), dinheiro(l.pagoAluguelCentavos), dinheiro(l.valorTotalCentavos), dinheiro(l.totalCentavos), dinheiro(l.boletoCentavos),
              ])}
              rodape={ultima ? [["", "TOTAL", "", dinheiro(r.resumo.totalPrevisto), "", "", dinheiro(0), dinheiro(0), dinheiro(totalPintura), dinheiro(r.resumo.totalPendente), "", dinheiro(r.resumo.totalTaxas), dinheiro(totalPagoAluguel), dinheiro(r.resumo.totalRecebido), dinheiro(totalValorTotal), dinheiro(r.resumo.totalBoleto)]] : undefined}
            />
            {ultima ? (
              <div className="campos-linha">
                <Campo rotulo="TOTAL" valor={dinheiro(r.resumo.totalRecebido)} />
                <Campo rotulo="VALOR PENDENTE DO MÊS" valor={dinheiro(r.resumo.totalPendente)} />
                <Campo rotulo="VALOR LÍQUIDO RECEBIDO" valor={dinheiro(r.resumo.totalRecebido)} />
                <Campo rotulo="R$ BOLETO" valor={dinheiro(r.resumo.totalBoleto)} />
              </div>
            ) : null}
            <RodapeFolha />
          </section>
        );
      })}

      {paginasDeRateio(r.rateio, r.pendencias).map((grupo, i, todos) => {
        const ultimaDoRateio = i === ultimaPaginaComRateio(todos);
        const ultimaGeral = i === todos.length - 1;
        return (
          <section className="pagina" key={`rateio-${i}`}>
            <Cabecalho r={r} comFaixa mesExtenso={mesExtenso(r.competencia)} />
            {grupo.rateio.length > 0 || i === 0 ? (
              <Tabela
                titulo="Relação de rateio de água, luz, taxa de limpeza"
                larguras={["5%", "25%", "12%", "12%", "12%", "12%", "10%", "12%", "10%"]}
                colunas={["Nº", "Inquilino", "Aluguel", "Água", "Luz", "Taxa de limpeza", "Outras", "Valor pago", "Total"]}
                linhas={grupo.rateio.map((x) => [x.numero, <LocatarioCelula key="inq" nome={x.inquilino} documento={x.inquilinoDocumento} />, dinheiro(x.aluguelCentavos), dinheiro(x.aguaCentavos), dinheiro(x.luzCentavos), dinheiro(x.limpezaCentavos), dinheiro(x.outrasCentavos), dinheiro(x.valorPagoCentavos), dinheiro(x.totalCentavos)])}
                rodape={ultimaDoRateio ? [["TOTAL", "", dinheiro(r.rateio.reduce((s, x) => s + x.aluguelCentavos, 0)), dinheiro(somaRateio("aguaCentavos")), dinheiro(somaRateio("luzCentavos")), dinheiro(somaRateio("limpezaCentavos")), dinheiro(somaRateio("outrasCentavos")), dinheiro(r.rateio.reduce((s, x) => s + x.valorPagoCentavos, 0)), dinheiro(r.rateio.reduce((s, x) => s + x.totalCentavos, 0))]] : undefined}
              />
            ) : null}
            {ultimaDoRateio ? <p className="nota">O rateio é cobrado do inquilino à parte do aluguel fixo e entra como arrecadado quando o lançamento do mês está pago.</p> : null}
            {grupo.pendencias.length > 0 || (ultimaGeral && r.pendencias.length === 0) ? (
              <Tabela
                titulo="Pendências detalhadas"
                larguras={["20%", "18%", "11%", "11%", "10%", "11%", "9%", "10%"]}
                colunas={["Inquilino", "Imóvel", "R$ locação", "Vencimento", "Status", "Data pagamento", "Valor pago", "Valor pendente"]}
                linhas={grupo.pendencias.map((l: LinhaLocatario) => [<LocatarioCelula key="loc" nome={l.locatario} documento={l.locatarioDocumento} />, l.imovel, dinheiro(l.aluguelCentavos), data(l.vencimento), rotuloStatus(l.status), data(l.dataPagamento), dinheiro(l.valorTotalCentavos), dinheiro(l.pendenciaCentavos)])}
                vazio="Nenhuma pendência neste mês."
              />
            ) : null}
            <RodapeFolha />
          </section>
        );
      })}

      <section className="pagina">
        <Cabecalho r={r} comFaixa mesExtenso={mesExtenso(r.competencia)} />
        <div className="duas-colunas">
          <div className="coluna-largura">
            <h3 className="faixa-cinza verde">RESUMO FINAL – {mes}</h3>
            <div className="lista-campos">
              <Campo rotulo="Total de inquilinos" valor={String(r.resumo.totalInquilinos)} />
              <Campo rotulo="Total adimplentes" valor={String(r.resumo.adimplentes)} />
              <Campo rotulo="Total com pendências" valor={String(r.resumo.comPendencias)} />
              <Campo rotulo="Total recebido pendências" valor={dinheiro(0)} />
              <Campo rotulo="Total geral de pendências no mês" valor={dinheiro(r.resumo.totalPendente)} />
              <Campo rotulo="Total arrecadado aluguel (pago)" valor={dinheiro(totalPagoAluguel)} />
              <Campo rotulo="Total arrecadado seguro imóvel" valor={dinheiro(0)} />
              <Campo rotulo="Total arrecadado seguro fiança" valor={dinheiro(0)} />
              <Campo rotulo="Total arrecadado taxa de pintura" valor={dinheiro(totalPintura)} />
              <Campo rotulo="Total arrecadado água" valor={dinheiro(somaRateio("aguaCentavos"))} />
              <Campo rotulo="Total arrecadado luz" valor={dinheiro(somaRateio("luzCentavos"))} />
              <Campo rotulo="Total arrecadado taxa de limpeza / condomínio" valor={dinheiro(somaRateio("limpezaCentavos"))} />
              <Campo rotulo="Acréscimos (multas) da competência" valor={dinheiro(multas)} />
              <Campo rotulo="Total de locação, água, luz, taxa de limpeza" valor={dinheiro(r.rateio.reduce((s, x) => s + x.aluguelCentavos, 0) + somaRateio("aguaCentavos") + somaRateio("luzCentavos") + somaRateio("limpezaCentavos"))} />
              <Campo rotulo="Créditos da competência" valor={dinheiro(r.resumo.totalCreditosDoLocador ?? 0)} />
              <Campo rotulo="TOTAL GERAL ARRECADADO NO MÊS" valor={dinheiro(r.resumo.totalArrecadado)} />
            </div>
            <h3 className="faixa-cinza">CONTA PARA REPASSE</h3>
            <div className="lista-campos">
              <Campo rotulo="Banco" valor={r.locador.banco ?? "—"} />
              <Campo rotulo="Agência" valor={r.locador.agencia ?? "—"} />
              <Campo rotulo="Conta" valor={r.locador.conta ?? "—"} />
              <Campo rotulo="Chave Pix" valor={r.locador.pix ?? "—"} />
            </div>
          </div>
          <div className="coluna-largura">
            <Tabela
              titulo="Despesa do mês (cobrada do locador)"
              larguras={["60%", "20%", "20%"]}
              colunas={["Descrição", "Data", "Valor"]}
              linhas={r.despesasDoLocador.map((d) => [d.descricao, data(d.data), dinheiro(d.valorCentavos)])}
              vazio="Nenhuma despesa cobrada do locador neste mês."
            />
            {r.creditosDoLocador?.length ? (
              <Tabela
                titulo="Créditos do mês (do locador)"
                larguras={["60%", "20%", "20%"]}
                colunas={["Descrição", "Data", "Valor"]}
                linhas={r.creditosDoLocador.map((d) => [d.descricao, data(d.data), dinheiro(d.valorCentavos)])}
              />
            ) : null}
            <div className="lista-campos">
              <Campo rotulo="Total de despesa do mês" valor={dinheiro(r.resumo.totalDespesasDoLocador)} />
              <Campo rotulo={r.linhas.some((l) => l.taxaBps !== undefined && l.taxaBps !== r.taxaBps) ? "Taxa de administração (varia por imóvel)" : `Taxa de administração (${(r.taxaBps / 100).toFixed(2).replace(".", ",")}%)`} valor={dinheiro(r.resumo.totalTaxas)} />
              <Campo rotulo="Valor líquido a repassar" valor={dinheiro(r.resumo.totalAPagar)} />
              <Campo rotulo="Data do repasse" valor={data(r.repasseLiberadoEm)} />
            </div>
            <h3 className="faixa-cinza">INDICADORES DE DESEMPENHO</h3>
            <IndicadoresDesempenho d={r.desempenho} />
            <h3 className="faixa-cinza">OBSERVAÇÕES</h3>
            <div className="caixa-observacoes">{r.observacoes}</div>
          </div>
        </div>
        <RodapeFolha />
      </section>
      <section className="pagina">
        <Cabecalho r={r} comFaixa mesExtenso={mesExtenso(r.competencia)} />
        <div className="bloco-desempenho">
          <h3 className="faixa-cinza">DESEMPENHO DAS LOCAÇÕES DO LOCADOR</h3>
          <Desempenho d={r.desempenho} />
        </div>
        <RodapeFolha />
      </section>
    </div>
  );
}

/**
 * Rateio e pendências por página, com no máximo 10 linhas por tabela. Sem pendência, a mensagem fica na última página do rateio.
 * Com pendência, cada bloco de 10 pendências ganha a sua página.
 */
function paginasDeRateio(rateio: LinhaRateio[], pendencias: LinhaLocatario[]): { rateio: LinhaRateio[]; pendencias: LinhaLocatario[] }[] {
  const paginas: { rateio: LinhaRateio[]; pendencias: LinhaLocatario[] }[] = [];
  for (const grupo of paginasDeLocatarios(rateio)) paginas.push({ rateio: grupo, pendencias: [] });
  for (const grupo of paginasDeLocatarios(pendencias)) {
    if (pendencias.length === 0) break;
    paginas.push({ rateio: [], pendencias: grupo });
  }
  return paginas;
}

function ultimaPaginaComRateio(paginas: { rateio: LinhaRateio[] }[]): number {
  let indice = 0;
  paginas.forEach((p, i) => {
    if (p.rateio.length > 0) indice = i;
  });
  return indice;
}

/** Locatários por página: 10 linhas. Mais que isso quebra em outra página, para a folha não estourar. */
const LINHAS_POR_PAGINA = 10;
function paginasDeLocatarios<T>(linhas: T[]): T[][] {
  if (linhas.length === 0) return [[]];
  const grupos: T[][] = [];
  for (let i = 0; i < linhas.length; i += LINHAS_POR_PAGINA) grupos.push(linhas.slice(i, i + LINHAS_POR_PAGINA));
  return grupos;
}

/** Nome do locatário com o CPF ou CNPJ logo abaixo. */
function LocatarioCelula({ nome, documento }: { nome: string; documento: string | null }) {
  return (
    <>
      {nome}
      <span className="documento">{formatarDocumento(documento)}</span>
    </>
  );
}

function Cabecalho({ r, comFaixa = false, mesExtenso: mes = "" }: { r: RelatorioLocador; comFaixa?: boolean; mesExtenso?: string }) {
  return (
    <header className="cabecalho">
      <div className="linha-cabecalho">
        {/* eslint-disable-next-line @next/next/no-img-element -- imagem estática da pasta public, usada no PDF */}
        <img src="/logo.png" alt="Soluções Imobiliárias" className="logo" />
        {comFaixa ? (
          <>
            <span className="barra-inclinada" />
            <div className="faixa-titulo">
              RELATÓRIO MENSAL DE LOCAÇÃO –{" "}<span className="mes-dourado">{mes}</span>
            </div>
            <span className="barra-inclinada" />
          </>
        ) : null}
      </div>
      <div className="identificacao">
        <div className="bloco-id">
          <span className="rotulo-id">PROPRIETÁRIO:</span>
          <strong className="nome-id">{r.locador.nome}</strong>
        </div>
        <div className="divisor-dourado" />
        <div className="bloco-id">
          <span className="rotulo-id">CIDADE:</span>
          <strong className="nome-id">{cidadeComUf(r.locador.cidade, r.locador.uf)}</strong>
        </div>
      </div>
    </header>
  );
}

function IndicadoresDesempenho({ d }: { d: DesempenhoLocador }) {
  return (
    <div className="lista-campos">
      <Campo rotulo="Receita atual (recebido no mês)" valor={dinheiro(d.meses[d.meses.length - 1].recebido ?? 0)} />
      <Campo rotulo="Variação em relação ao mês anterior" valor={d.variacaoMesAnteriorBps === null ? "Sem mês anterior para comparação" : percentual(d.variacaoMesAnteriorBps)} />
      <Campo rotulo="Locatários ativos" valor={String(d.locatariosAtivos)} />
      <Campo rotulo="Índice de recebimento" valor={percentual(d.indiceRecebimentoBps)} />
    </div>
  );
}

function Desempenho({ d }: { d: DesempenhoLocador }) {
  const largura = 500;
  const altura = 200;
  const margemEsq = 52;
  const margemSup = 26;
  const margemInf = 26;
  const larguraPlano = largura - margemEsq - 40;
  const alturaPlano = altura - margemSup - margemInf;
  const teto = Math.max(1, ...d.meses.flatMap((m) => [m.previsto ?? 0, m.recebido ?? 0]));
  const yDe = (v: number) => margemSup + alturaPlano - (v / teto) * alturaPlano;
  const xDe = (i: number) => margemEsq + (i * larguraPlano) / Math.max(1, d.meses.length - 1);
  const pontos = (serie: (number | null)[]) =>
    serie.flatMap((v, i) => (v == null ? [] : [`${xDe(i)},${yDe(v)}`])).join(" ");
  const marcas = [0, 0.25, 0.5, 0.75, 1].map((f) => teto * f);

  const total = d.imoveisTotal;
  const vagos = total - d.imoveisOcupados;
  const alturaBase = 130;
  const baseY = 160;
  const barra = (n: number) => (total > 0 ? (n / total) * alturaBase : 0);
  const pct = (n: number) => (total > 0 ? `${((n / total) * 100).toFixed(1).replace(".", ",")}%` : "0,0%");

  return (
    <div className="desempenho">
      <div className="coluna-largura">
        <h3 className="faixa-cinza">Evolução da receita (6 meses)</h3>
        <svg role="img" aria-label="Receita prevista e recebida nos seis meses até a competência" viewBox={`0 0 ${largura} ${altura}`} width={largura} height={altura} className="grafico">
          {marcas.map((t) => (
            <g key={t}>
              <line x1={margemEsq} x2={largura - 10} y1={yDe(t)} y2={yDe(t)} stroke="#D0D5DD" />
              <text x={margemEsq - 6} y={yDe(t) + 3} textAnchor="end" fontSize="9" fill="#475467">{`${Math.round(t / 100000)}K`}</text>
            </g>
          ))}
          <line x1={margemEsq} x2={margemEsq} y1={margemSup} y2={margemSup + alturaPlano} stroke="#101828" />
          <polyline points={pontos(d.meses.map((m) => m.previsto))} fill="none" stroke="#1D2939" strokeWidth={2.5} />
          <polyline points={pontos(d.meses.map((m) => m.recebido))} fill="none" stroke="#002356" strokeWidth={2.5} />
          {d.meses.map((m, i) => (
            <g key={m.competencia}>
              {m.previsto != null && <rect x={xDe(i) - 3} y={yDe(m.previsto) - 3} width={6} height={6} fill="#1D2939" />}
              {m.recebido != null && <rect x={xDe(i) - 3} y={yDe(m.recebido) - 3} width={6} height={6} fill="#002356" />}
              <text x={xDe(i)} y={altura - 8} textAnchor="middle" fontSize="9" fill="#475467">{competenciaTexto(m.competencia).replace(/\/20(\d\d)$/, "/$1")}</text>
            </g>
          ))}
          <rect x={largura - 190} y={8} width={10} height={6} fill="#1D2939" />
          <text x={largura - 175} y={14} fontSize="9" fill="#101828">PREVISTO</text>
          <rect x={largura - 95} y={8} width={10} height={6} fill="#002356" />
          <text x={largura - 80} y={14} fontSize="9" fill="#101828">RECEBIDO</text>
        </svg>
        <p className="nota">Linha cinza-escura: previsto. Linha azul: recebido. Mês sem cobrança não tem ponto.</p>
      </div>

      <div className="coluna-largura">
        <h3 className="faixa-cinza">Ocupação das locações</h3>
        <svg role="img" aria-label={`Imóveis ocupados: ${d.imoveisOcupados}. Vagos: ${vagos}.`} viewBox="0 0 300 190" width={300} height={190} className="grafico">
          <line x1={40} x2={260} y1={baseY} y2={baseY} stroke="#101828" />
          {[
            { x: 70, n: d.imoveisOcupados, cor: "#16A34A", rotulo: "Ocupados" },
            { x: 170, n: vagos, cor: "#EA580C", rotulo: "Vagos" },
          ].map((b) => (
            <g key={b.rotulo}>
              <rect x={b.x} y={baseY - barra(b.n)} width={70} height={barra(b.n)} fill={b.cor} />
              <text x={b.x + 35} y={baseY - barra(b.n) - 6} textAnchor="middle" fontSize="12" fontWeight="bold" fill="#101828">{b.n}</text>
              <text x={b.x + 35} y={baseY + 14} textAnchor="middle" fontSize="9" fill={b.cor}>{b.rotulo}</text>
              <text x={b.x + 35} y={baseY + 26} textAnchor="middle" fontSize="9" fill="#475467">{pct(b.n)}</text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

function RodapeFolha() {
  return (
    <footer className="rodape-folha">
      <strong>GM SOLUÇÕES IMOBILIÁRIAS</strong>
      <div>RUA NICOLAU SCHUANS, Nº 51, SALA 08, GALERIA RIO, SANTO ANTÔNIO, RIO BANANAL – ES, CEP 29920-000</div>
      <div>WHATSAPP (27) 99512-5004 • CONTATO@GMSOLUCOESIMOBILIARIAS.COM.BR</div>
      <div>ATENDEMOS ES-MG-BA</div>
    </footer>
  );
}

function Tabela({ titulo, colunas, larguras, linhas, rodape, vazio }: { titulo: string; colunas: string[]; larguras: string[]; linhas: ReactNode[][]; rodape?: string[][]; vazio?: string }) {
  return (
    <section className="tabela-bloco">
      <h3 className="faixa-cinza">{titulo}</h3>
      <table className="tabela">
        <colgroup>
          {larguras.map((w, i) => <col key={i} style={{ width: w }} />)}
        </colgroup>
        <thead>
          <tr>
            {colunas.map((c) => (
              <th key={c}>{c.toUpperCase()}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.length === 0 && vazio ? (
            <tr><td colSpan={colunas.length} className="vazio">{vazio}</td></tr>
          ) : null}
          {linhas.map((linha, i) => (
            <tr key={i}>
              {linha.map((celula, j) => (
                <td key={j}>{celula}</td>
              ))}
            </tr>
          ))}
          {(rodape ?? []).map((linha, i) => (
            <tr key={`r${i}`} className="total">
              {linha.map((celula, j) => (
                <td key={j}>{celula}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Campo({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="campo">
      <span>{rotulo}</span>
      <strong>{valor}</strong>
    </div>
  );
}

const ESTILO_FOLHA = `
.area-impressao { display: flex; flex-direction: column; background: #fff; }
.pagina { position: relative; width: 1123px; height: 186mm; overflow: hidden; box-sizing: border-box; padding: 22px 26px 88px; background: #fff; color: #101828;
  font-family: Arial, Helvetica, sans-serif; font-size: 10px; line-height: 1.3; display: flex; flex-direction: column; gap: 8px;
  page-break-after: always; break-after: page; }
.pagina:last-child { page-break-after: auto; break-after: auto; }
.cabecalho { display: flex; flex-direction: column; gap: 6px; }
.linha-cabecalho { display: flex; align-items: center; gap: 8px; height: 58px; }
.logo { width: 150px; height: 44px; object-fit: contain; flex: 0 0 auto; }
.barra-inclinada { width: 3px; height: 54px; background: #C9A227; transform: skewX(-20deg); flex: 0 0 auto; }
.faixa-titulo { flex: 1 1 auto; height: 54px; display: flex; align-items: center; justify-content: center; background: #1A365D; color: #fff; font: 700 15px Arial, Helvetica, sans-serif; clip-path: polygon(2% 0, 100% 0, 98% 100%, 0 100%); }
.mes-dourado { color: #C9A227; }
.identificacao { display: flex; align-items: stretch; gap: 14px; border: 1px solid #D9D2B5; padding: 5px 8px; }
.bloco-id { flex: 1 1 50%; }
.divisor-dourado { width: 1px; background: #C9A227; }
.rotulo-id { display: block; color: #4F5B72; font-size: 9px; }
.nome-id { font-size: 11px; }
.faixa-cinza { margin: 0; padding: 4px; background: #DCE6F1; color: #1A365D; font: 700 11px Arial, Helvetica, sans-serif; text-align: center; }
.faixa-cinza.verde { background: #92D050; }
.tabela-bloco { display: flex; flex-direction: column; }
.tabela { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 9px; }
.tabela th, .tabela td { border: 1px solid #8D99AE; padding: 2px 3px; text-align: left; vertical-align: top; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.tabela th { background: #F6F8FC; color: #1A365D; font-weight: 700; text-align: center; vertical-align: middle; font-size: 7.5px; line-height: 1.2; padding: 3px 1px; letter-spacing: 0; overflow-wrap: normal; word-break: normal; hyphens: none; }
.tabela td.vazio { color: #4F5B72; text-align: center; }
.tabela tr.total td { font-weight: 700; background: #D9D9D9; }
.documento { display: block; color: #4F5B72; font-size: 8px; }
.campos-linha { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.campo { display: flex; justify-content: space-between; gap: 8px; border-bottom: 1px solid #E8ECF3; padding: 2px 0; }
.campo span { color: #4F5B72; }
.campo strong { font-variant-numeric: tabular-nums; }
.lista-campos { display: flex; flex-direction: column; }
.nota { margin: 0; color: #4F5B72; font-size: 9px; }
.rodape-folha { position: absolute; left: 26px; right: 26px; bottom: 32px; margin-top: 0; padding-top: 6px; border-top: 1px solid #C9A227; text-align: center; color: #1A365D; font-size: 8px; line-height: 1.4; }
.rodape-folha strong { font-size: 9px; }
.duas-colunas { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; align-items: start; }
.coluna-largura { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.bloco-desempenho { display: flex; flex-direction: column; gap: 6px; }
.desempenho { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
.grafico { width: 100%; height: auto; }
.caixa-observacoes { border: 1px solid #A9B4C6; min-height: 110px; padding: 6px 8px; font-size: 11px; white-space: pre-wrap; margin-top: 6px; }
@page { size: A4 landscape; margin: 0; }
@media print { body * { visibility: hidden; } .area-impressao, .area-impressao * { visibility: visible; -webkit-print-color-adjust: exact; print-color-adjust: exact; } .area-impressao { position: absolute; left: 0; top: 0; width: 297mm; } .no-print { display: none !important; } }
`;

function dinheiro(centavos: number): string {
  return formatarReais(centavos).replace("R$ ", "");
}

function percentual(bps: number | null): string {
  if (bps === null) return "—";
  return `${(bps / 100).toFixed(1).replace(".", ",")}%`;
}

function data(iso: string | null): string {
  if (!iso) return "—";
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

function competenciaTexto(competencia: string): string {
  const [a, m] = competencia.split("-");
  return `${m}/${a}`;
}

const MESES = ["JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO", "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"];

function mesExtenso(competencia: string): string {
  const [a, m] = competencia.split("-");
  return `${MESES[Number(m) - 1]} DE ${a}`;
}
