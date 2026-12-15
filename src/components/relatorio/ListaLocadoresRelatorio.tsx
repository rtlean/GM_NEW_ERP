"use client";

import Link from "next/link";
import { useState } from "react";
import { contemTexto } from "@/lib/busca-texto";

type Locador = { id: number; nome: string };

// Lista de locadores do relatório com caixa de busca (dez/2026). Filtra por nome, sem diferenciar acento nem maiúscula.
export function ListaLocadoresRelatorio({ locadores, escolhido, competencia }: { locadores: Locador[]; escolhido: number | undefined; competencia: string }) {
  const [busca, setBusca] = useState("");
  const visiveis = locadores.filter((l) => contemTexto(l.nome, busca));

  return (
    <nav aria-label="Locadores" className="no-print flex min-w-[240px] flex-1 flex-col gap-2">
      <input
        type="search"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Buscar locador pelo nome"
        aria-label="Buscar locador pelo nome"
        className="min-h-11 rounded-[10px] border border-[#A9B4C6] bg-white px-3 text-[14px]"
      />
      {locadores.length === 0 ? <p className="text-muted">Nenhum locador cadastrado.</p> : null}
      {locadores.length > 0 && visiveis.length === 0 ? <p className="text-muted">Nenhum locador encontrado.</p> : null}
      <div className="flex max-h-[1000px] flex-col gap-1.5 overflow-y-auto">
        {visiveis.map((l) => {
          const ativo = l.id === escolhido;
          return (
            <Link key={l.id} href={`/relatorio?comp=${competencia}&dono=${l.id}`} aria-current={ativo ? "page" : undefined} className={`min-h-12 rounded-xl border-2 bg-white px-3 py-2 text-[14px] font-semibold text-navy ${ativo ? "border-navy" : "border-[#E8ECF3]"}`}>
              {l.nome}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
