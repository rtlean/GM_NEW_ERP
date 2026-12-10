import Link from "next/link";
import { exigirAcesso } from "@/lib/acesso";
import { mascararDocumento } from "@/lib/locadores";
import { listarArquivosDoLocatario, listarMinutas, type ArquivoDoLocatario } from "@/lib/minutas";
import { contarSituacoes, lerFiltroSituacao, ROTULO_SITUACAO, type FiltroSituacao, type Situacao } from "@/lib/minutas-regras";
import { FormularioMinuta } from "@/components/minutas/FormularioMinuta";
import { alterarArquivamentoAction } from "./actions";

// Aba Minutas (docs/historias/fatia-minutas.md), no mesmo visual da tela de Locatários: lista à esquerda, minuta à direita.

const FILTROS: { valor: FiltroSituacao; rotulo: string }[] = [
  { valor: "todas", rotulo: "Todas" },
  { valor: "sem-minuta", rotulo: ROTULO_SITUACAO["sem-minuta"] },
  { valor: "aguardando", rotulo: ROTULO_SITUACAO.aguardando },
  { valor: "preenchida", rotulo: ROTULO_SITUACAO.preenchida },
];

const COR: Record<Situacao, string> = {
  "sem-minuta": "bg-[#EEF2F8] text-[#4F5B72]",
  aguardando: "bg-[#FBF3D9] text-[#7A4A00]",
  preenchida: "bg-[#DDF0E7] text-[#17533B]",
};

const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default async function PaginaMinutas({
  searchParams,
}: {
  searchParams: Promise<{ busca?: string; situacao?: string; ativos?: string; id?: string; salvo?: string }>;
}) {
  await exigirAcesso("minutas");
  const { busca = "", situacao, ativos, id, salvo } = await searchParams;
  const filtro = lerFiltroSituacao(situacao);
  const soAtivos = ativos === "1";

  const todas = await listarMinutas({ busca, soAtivos });
  const contagem = contarSituacoes(todas.map((m) => m.situacao));
  const lista = filtro === "todas" ? todas : todas.filter((m) => m.situacao === filtro);
  const selecionado = lista.find((m) => m.locatarioId === Number(id)) ?? lista[0];
  const minutasDoLocatario = selecionado ? await listarArquivosDoLocatario(selecionado.locatarioId) : { ativas: [], arquivadas: [] };

  const params = (extra: Record<string, string>) =>
    new URLSearchParams({ ...(busca ? { busca } : {}), ...(filtro !== "todas" ? { situacao: filtro } : {}), ...(soAtivos ? { ativos: "1" } : {}), ...extra });
  const link = (extra: Record<string, string>) => `/minutas?${params(extra).toString()}`;

  return (
    <section className="flex flex-col gap-5">
      <header>
        <h1 className="text-3xl font-extrabold text-[#002356]">Minutas de contrato</h1>
        <p className="text-[#4F5B72]">
          {contagem["sem-minuta"]} sem minuta · {contagem.aguardando} aguardando preenchimento · {contagem.preenchida} preenchidas
        </p>
      </header>

      {salvo ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#DDF0E7] px-4 py-3 font-semibold text-[#17533B]">
          <span>{salvo === "preenchida" ? "Minuta preenchida guardada. Baixe e envie ao dono." : "Minuta anexada. Aguardando preenchimento."}</span>
          <Link href={link({ ...(selecionado ? { id: String(selecionado.locatarioId) } : {}) })} className="min-h-11 px-3 py-3 font-bold">
            Fechar
          </Link>
        </div>
      ) : null}

      <form method="get" className="flex flex-wrap items-center gap-2">
        {filtro !== "todas" ? <input type="hidden" name="situacao" value={filtro} /> : null}
        {soAtivos ? <input type="hidden" name="ativos" value="1" /> : null}
        <input
          type="search"
          name="busca"
          defaultValue={busca}
          aria-label="Buscar locatário por nome ou CPF/CNPJ"
          placeholder="Buscar por nome ou CPF/CNPJ"
          className="min-h-11 w-full max-w-[460px] flex-1 rounded-[10px] border border-[#D8DEE9] bg-white px-3.5 text-[14px] text-[#0E1B33]"
        />
        {FILTROS.map((f) => {
          const ativo = filtro === f.valor;
          const destino = params({});
          if (f.valor === "todas") destino.delete("situacao");
          else destino.set("situacao", f.valor);
          return (
            <Link
              key={f.valor}
              href={`/minutas?${destino.toString()}`}
              aria-current={ativo ? "true" : undefined}
              className={`flex min-h-11 items-center rounded-full border px-4 text-[13px] font-semibold ${ativo ? "border-[#002356] bg-[#002356] text-white" : "border-[#D8DEE9] bg-white text-[#002356]"}`}
            >
              {f.rotulo}
            </Link>
          );
        })}
        <Link
          href={(() => {
            const d = params({});
            if (soAtivos) d.delete("ativos");
            else d.set("ativos", "1");
            return `/minutas?${d.toString()}`;
          })()}
          aria-current={soAtivos ? "true" : undefined}
          className={`flex min-h-11 items-center rounded-full border px-4 text-[13px] font-semibold ${soAtivos ? "border-[#002356] bg-[#002356] text-white" : "border-[#D8DEE9] bg-white text-[#002356]"}`}
        >
          Só com contrato ativo
        </Link>
      </form>

      <div className="flex flex-wrap items-start gap-5">
        <section aria-label="Lista de locatários" className="flex max-h-[660px] min-w-[300px] flex-1 flex-col gap-2 overflow-y-auto p-0.5">
          {lista.length === 0 ? (
            <p className="rounded-xl border border-[#E8ECF3] bg-white p-4 text-[#4F5B72]">Nenhum locatário encontrado.</p>
          ) : (
            lista.map((m) => {
              const ativo = selecionado?.locatarioId === m.locatarioId;
              return (
                <Link
                  key={m.locatarioId}
                  href={link({ id: String(m.locatarioId) })}
                  aria-current={ativo ? "page" : undefined}
                  className={`flex min-h-[56px] items-center justify-between gap-3 rounded-[14px] border-2 bg-white px-3.5 py-2 ${ativo ? "border-[#002356]" : "border-[#E8ECF3]"}`}
                >
                  <span className="flex flex-col">
                    <strong className="text-[#002356]">{m.nome}</strong>
                    <span className="text-[12px] text-[#4F5B72]">{mascararDocumento(m.documento)}</span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold ${COR[m.situacao]}`}>{ROTULO_SITUACAO[m.situacao]}</span>
                </Link>
              );
            })
          )}
        </section>

        {selecionado ? (
          <section aria-label="Minuta do locatário" className="flex min-w-[320px] flex-[2] flex-col gap-4 rounded-2xl border border-[#E8ECF3] bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-[22px] font-extrabold leading-tight text-[#002356]">{selecionado.nome}</h2>
                <p className="text-[#4F5B72]">
                  {mascararDocumento(selecionado.documento)} · {selecionado.contratoAtivo ? "com contrato ativo" : "sem contrato ativo"}
                </p>
              </div>
              <span className={`rounded-full px-3 py-1.5 text-[13px] font-bold ${COR[selecionado.situacao]}`}>{ROTULO_SITUACAO[selecionado.situacao]}</span>
            </div>

            {minutasDoLocatario.ativas.length === 0 ? (
              <p className="rounded-xl bg-[#F6F8FC] p-3.5 text-[#4F5B72]">Nenhuma minuta anexada para este locatário.</p>
            ) : (
              <ListaMinutas arquivos={minutasDoLocatario.ativas} />
            )}

            {minutasDoLocatario.arquivadas.length > 0 ? (
              <details className="rounded-xl border border-[#E8ECF3] p-3.5">
                <summary className="cursor-pointer font-semibold text-[#4F5B72]">Arquivadas ({minutasDoLocatario.arquivadas.length})</summary>
                <div className="mt-3">
                  <ListaMinutas arquivos={minutasDoLocatario.arquivadas} arquivadas />
                </div>
              </details>
            ) : null}

            <FormularioMinuta
              key={selecionado.locatarioId}
              locatarioId={selecionado.locatarioId}
              voltar={`?${params({}).toString()}`}
            />
          </section>
        ) : null}
      </div>
    </section>
  );
}

function ListaMinutas({ arquivos, arquivadas = false }: { arquivos: ArquivoDoLocatario[]; arquivadas?: boolean }) {
  return (
    <ul className="flex flex-col gap-2">
      {arquivos.map((a) => (
        <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F6F8FC] p-3.5">
          <span className="flex min-w-0 flex-col">
            <strong className="truncate">{a.nome}</strong>
            <span className="text-[13px] text-[#4F5B72]">
              {dataHora(a.enviadoEm)}
              {a.enviadoPor ? ` · ${a.enviadoPor}` : ""} · {ROTULO_SITUACAO[a.situacao]}
            </span>
          </span>
          <span className="flex flex-wrap items-center gap-2">
            <a href={`/api/minutas/arquivo/${a.id}`} className="flex min-h-11 items-center rounded-[10px] border border-[#A9B4C6] px-4 font-semibold text-[#002356]">
              Baixar
            </a>
            {arquivadas ? null : (
              <a
                href={`mailto:?subject=${encodeURIComponent(`Minuta: ${a.nome}`)}&body=${encodeURIComponent("Segue a minuta preenchida. Anexe o arquivo baixado antes de enviar.")}`}
                className="flex min-h-11 items-center rounded-[10px] border border-[#A9B4C6] px-4 font-semibold text-[#002356]"
              >
                Enviar por e-mail
              </a>
            )}
            <form action={alterarArquivamentoAction}>
              <input type="hidden" name="arquivoId" value={a.id} />
              <button
                name="acao"
                value={arquivadas ? "restaurar" : "arquivar"}
                className="min-h-11 rounded-[10px] border border-[#A9B4C6] px-4 font-semibold text-[#002356]"
              >
                {arquivadas ? "Restaurar" : "Arquivar"}
              </button>
            </form>
          </span>
        </li>
      ))}
    </ul>
  );
}
