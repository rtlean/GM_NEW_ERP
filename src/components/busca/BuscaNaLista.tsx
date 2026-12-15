"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { contemTexto } from "@/lib/busca-texto";

// Caixa de busca para listas já montadas no servidor (dez/2026).
// Esconde os itens com data-busca que não batem com o texto e os grupos com data-grupo que ficarem sem nenhum item visível.
export function BuscaNaLista({
  children,
  placeholder,
  className,
  listaClassName,
}: {
  children: ReactNode;
  placeholder: string;
  className?: string;
  listaClassName?: string;
}) {
  const [busca, setBusca] = useState("");
  const listaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const lista = listaRef.current;
    if (!lista) return;
    lista.querySelectorAll<HTMLElement>("[data-busca]").forEach((el) => {
      el.hidden = !contemTexto(el.dataset.busca ?? "", busca);
    });
    lista.querySelectorAll<HTMLElement>("[data-grupo]").forEach((grupo) => {
      grupo.hidden = busca.trim() !== "" && !grupo.querySelector("[data-busca]:not([hidden])");
    });
  }, [busca, children]);

  return (
    <div className={className}>
      <input
        type="search"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="min-h-11 w-full rounded-[10px] border border-[#A9B4C6] bg-white px-3 text-[14px]"
      />
      <div ref={listaRef} className={listaClassName}>
        {children}
      </div>
    </div>
  );
}
