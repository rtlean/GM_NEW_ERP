"use client";

import { useFormStatus } from "react-dom";

/** Botão "Liberar" que trava enquanto o servidor grava, para um segundo clique não liberar em dobro. */
export function BotaoLiberar({ semValor }: { semValor: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={semValor || pending} className="min-h-11 rounded-[10px] bg-navy px-3 text-[14px] font-bold text-white disabled:opacity-50">
      {pending ? "Liberando..." : "Liberar"}
    </button>
  );
}
