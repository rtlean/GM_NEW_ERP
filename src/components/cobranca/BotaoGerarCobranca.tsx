"use client";

import { useActionState } from "react";
import { gerarCobrancaContratoAction, type EstadoLinha } from "@/app/cobranca/actions";

// Gera a cobrança de um contrato no mês (só este contrato).
export function BotaoGerarCobranca({ contratoId, ownerId, competencia }: { contratoId: number; ownerId: number; competencia: string }) {
  const [estado, acao, enviando] = useActionState<EstadoLinha, FormData>(gerarCobrancaContratoAction, undefined);
  return (
    <form action={acao} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="contratoId" value={contratoId} />
      <input type="hidden" name="ownerId" value={ownerId} />
      <input type="hidden" name="competencia" value={competencia} />
      <button type="submit" disabled={enviando} className="min-h-11 rounded-[10px] bg-navy px-4 text-[14px] font-bold text-white disabled:opacity-60">
        {enviando ? "Gerando..." : "Gerar cobrança"}
      </button>
      {estado?.erro ? <span role="alert" className="font-semibold text-[#8A1F1F]">{estado.erro}</span> : null}
      {estado?.ok ? <span role="status" className="font-semibold text-[#1F5C36]">{estado.ok}</span> : null}
    </form>
  );
}
