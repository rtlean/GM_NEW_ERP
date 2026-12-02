"use client";

import { useState, type InputHTMLAttributes } from "react";
import { completarValor, mascararValor } from "@/lib/dinheiro";

// Campo de valor em reais: mostra "1.200" enquanto digita e completa ",00" ao sair. Envia só o texto (o servidor converte).
type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "defaultValue" | "onChange" | "onBlur"> & {
  defaultValue?: string;
};

export function CampoValor({ defaultValue = "", ...resto }: Props) {
  const [valor, setValor] = useState(mascararValor(defaultValue));
  return (
    <input
      {...resto}
      type="text"
      inputMode="decimal"
      value={valor}
      onChange={(e) => setValor(mascararValor(e.target.value))}
      onBlur={() => setValor(completarValor(valor))}
    />
  );
}
