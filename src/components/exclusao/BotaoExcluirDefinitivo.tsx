"use client";

import { useActionState } from "react";
import { excluirRegistroAction, type EstadoExclusao } from "@/app/exclusao/actions";

// Exclusão definitiva com confirmação. O servidor confere vínculos, mês fechado e perfil antes de apagar.
export function BotaoExcluirDefinitivo({ tabela, id, rotulo, pergunta }: { tabela: string; id: number; rotulo: string; pergunta: string }) {
  const [estado, acao, enviando] = useActionState<EstadoExclusao, FormData>(excluirRegistroAction, undefined);
  return (
    <form
      action={acao}
      onSubmit={(e) => {
        if (!window.confirm(`${pergunta} Esta exclusão é definitiva e não tem como desfazer.`)) e.preventDefault();
      }}
      className="flex flex-col gap-2"
    >
      <input type="hidden" name="tabela" value={tabela} />
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={enviando} className="min-h-11 self-start rounded-[10px] border border-[#9B1C1C] bg-white px-4 font-semibold text-[#9B1C1C] disabled:opacity-60">
        {enviando ? "Excluindo..." : rotulo}
      </button>
      {estado?.erro ? <p role="alert" className="font-semibold text-[#8A1F1F]">{estado.erro}</p> : null}
    </form>
  );
}
