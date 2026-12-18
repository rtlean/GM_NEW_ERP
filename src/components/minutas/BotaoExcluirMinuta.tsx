"use client";

import { useActionState } from "react";
import { excluirMinutaAction, type EstadoMinuta } from "@/app/minutas/actions";

/** Exclui de vez uma minuta, com confirmação pelo nome do arquivo (US-M.5). */
export function BotaoExcluirMinuta({ arquivoId, nome }: { arquivoId: number; nome: string }) {
  const [estado, acao, enviando] = useActionState<EstadoMinuta, FormData>(excluirMinutaAction, undefined);
  return (
    <form
      action={acao}
      onSubmit={(e) => {
        if (!window.confirm(`Excluir a minuta "${nome}"? Esta exclusão é definitiva e não tem como desfazer.`)) e.preventDefault();
      }}
      className="flex flex-col gap-1"
    >
      <input type="hidden" name="arquivoId" value={arquivoId} />
      <button type="submit" disabled={enviando} className="min-h-11 rounded-[10px] border border-[#E0A3A3] bg-white px-4 font-semibold text-[#9B1C1C] disabled:opacity-60">
        {enviando ? "Excluindo..." : "Excluir"}
      </button>
      {estado?.erro ? <span role="alert" className="text-[13px] font-semibold text-[#8A1F1F]">{estado.erro}</span> : null}
    </form>
  );
}
