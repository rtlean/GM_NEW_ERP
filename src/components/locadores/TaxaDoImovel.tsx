"use client";

import { useState, useTransition } from "react";
import { salvarTaxaDoContratoAction } from "@/app/locadores/actions";

const emTexto = (bps: number) => String(bps / 100).replace(".", ",");

/** US-4.10: taxa de administração do imóvel. Etiqueta quando é diferente do locador; o administrador também edita. */
export function TaxaDoImovel({ contratoId, taxaBps, taxaLocadorBps, podeEditar }: { contratoId: number; taxaBps: number | null; taxaLocadorBps: number; podeEditar: boolean }) {
  const efetiva = taxaBps ?? taxaLocadorBps;
  const [cobra, setCobra] = useState(efetiva > 0);
  const [taxa, setTaxa] = useState(emTexto(efetiva || taxaLocadorBps));
  const [mensagem, setMensagem] = useState<{ erro: boolean; texto: string } | null>(null);
  const [pendente, iniciar] = useTransition();
  const alterado = cobra !== efetiva > 0 || (cobra && taxa !== emTexto(efetiva));

  const etiqueta = efetiva === 0 ? "Sem taxa" : taxaBps !== null && taxaBps !== taxaLocadorBps ? `Taxa própria: ${emTexto(taxaBps)}%` : null;

  return (
    <div className="flex flex-wrap items-center gap-3 text-[13px]">
      {etiqueta ? <span className="rounded-full bg-[#FFF2D6] px-2.5 py-1 font-semibold text-[#7A4A00]">{etiqueta}</span> : null}
      {podeEditar ? (
        <>
          <label className="flex min-h-9 cursor-pointer items-center gap-2">
            <input type="checkbox" className="h-4 w-4" checked={cobra} disabled={pendente} onChange={(e) => { setCobra(e.target.checked); setMensagem(null); }} />
            Cobra taxa de administração
          </label>
          <label className="flex items-center gap-1.5">
            Taxa (%)
            <input
              type="text"
              inputMode="decimal"
              value={cobra ? taxa : "0"}
              disabled={!cobra || pendente}
              onChange={(e) => { setTaxa(e.target.value); setMensagem(null); }}
              className="h-9 w-16 rounded-lg border border-[#A9B4C6] bg-white px-2 text-right tabular-nums disabled:bg-[#EEF1F6]"
            />
          </label>
          {alterado ? (
            <button
              type="button"
              disabled={pendente}
              onClick={() =>
                iniciar(async () => {
                  const resposta = await salvarTaxaDoContratoAction(contratoId, cobra, taxa);
                  setMensagem(resposta?.erro ? { erro: true, texto: resposta.erro } : { erro: false, texto: "Taxa salva." });
                })
              }
              className="min-h-9 rounded-lg bg-[#002356] px-3 font-bold text-white disabled:opacity-60"
            >
              {pendente ? "Salvando…" : "Salvar taxa"}
            </button>
          ) : null}
        </>
      ) : null}
      {mensagem ? (
        <span role={mensagem.erro ? "alert" : "status"} className={mensagem.erro ? "text-red-700" : "text-[#17533B]"}>
          {mensagem.texto}
        </span>
      ) : null}
    </div>
  );
}
