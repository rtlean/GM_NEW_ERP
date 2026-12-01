"use client";

import { useActionState } from "react";
import { anexarMinutaAction, type EstadoMinuta } from "@/app/minutas/actions";

// Envio da minuta (.docx). Se já existe minuta, pede confirmação: só a versão mais recente é guardada.
export function FormularioMinuta({ locatarioId, locatario, temMinuta, voltar }: { locatarioId: number; locatario: string; temMinuta: boolean; voltar: string }) {
  const [estado, acao, enviando] = useActionState<EstadoMinuta, FormData>(anexarMinutaAction, undefined);

  return (
    <form
      action={acao}
      onSubmit={(e) => {
        if (temMinuta && !window.confirm(`A minuta atual de ${locatario} será substituída e não poderá ser recuperada. Continuar?`)) e.preventDefault();
      }}
      className="flex flex-col gap-3"
    >
      <input type="hidden" name="locatarioId" value={locatarioId} />
      <input type="hidden" name="voltar" value={voltar} />
      <label className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold text-muted">{temMinuta ? "Nova minuta (substitui a atual)" : "Minuta do contrato"}</span>
        <input
          type="file"
          name="arquivo"
          required
          accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="min-h-11 rounded-[10px] border border-[#D8DEE9] bg-white px-3.5 py-2 file:mr-3 file:rounded-[8px] file:border-0 file:bg-[#EEF2F8] file:px-3 file:py-1.5 file:font-semibold file:text-navy"
        />
        <span className="text-[12px] text-muted">Word (.docx), até 10 MB. Só a versão mais recente fica guardada.</span>
      </label>
      {estado?.erro ? (
        <p role="alert" className="rounded-[10px] bg-warn p-3 text-[14px] font-semibold text-[#8A1F1F]">
          {estado.erro}
        </p>
      ) : null}
      <button type="submit" disabled={enviando} className="min-h-11 self-start rounded-[10px] bg-navy px-5 font-bold text-white disabled:opacity-60">
        {enviando ? "Enviando…" : temMinuta ? "Substituir minuta" : "Anexar minuta"}
      </button>
    </form>
  );
}
