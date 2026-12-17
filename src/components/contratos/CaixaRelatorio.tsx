"use client";

import { useState, useTransition } from "react";
import { alternarNoRelatorioAction } from "@/app/contratos/actions";

/** Caixa que decide se o contrato aparece no relatório mensal. Salva na hora. */
export function CaixaRelatorio({ contratoId, incluido }: { contratoId: number; incluido: boolean }) {
  const [marcado, setMarcado] = useState(incluido);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  return (
    <label className="flex min-h-9 cursor-pointer items-center gap-2 text-[13px]">
      <input
        type="checkbox"
        className="h-4 w-4"
        checked={marcado}
        disabled={pendente}
        onChange={(e) => {
          const novo = e.target.checked;
          setMarcado(novo);
          setErro(null);
          iniciar(async () => {
            const resposta = await alternarNoRelatorioAction(contratoId, novo);
            if (resposta?.erro) {
              setMarcado(!novo);
              setErro(resposta.erro);
            }
          });
        }}
      />
      <span>{marcado ? "Sim" : "Não"}</span>
      {erro ? <span role="alert" className="text-[12px] text-red-700">{erro}</span> : null}
    </label>
  );
}
