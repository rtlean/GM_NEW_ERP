"use client";

import { useActionState, useState } from "react";
import { atualizarCobrancaAction, type EstadoLinha } from "@/app/cobranca/actions";

type Cobranca = { id: number; vencimento: string | null; dataPagamento: string | null; pagoCentavos: number; totalCentavos: number; status: string };

function centavosParaTexto(centavos: number): string {
  return (centavos / 100).toFixed(2).replace(".", ",");
}

// Lança vencimento, data de pagamento, valor pago e status. Marcar Pago preenche o valor com o total (pode ser reduzido: vira Parcial).
export function FormularioCobranca({ cobranca }: { cobranca: Cobranca }) {
  const [estado, acao, enviando] = useActionState<EstadoLinha, FormData>(atualizarCobrancaAction, undefined);
  const statusInicial = cobranca.status === "paid" ? "paid" : cobranca.status === "overdue" ? "overdue" : cobranca.status === "vacant" ? "vacant" : "open";
  const [status, setStatus] = useState(statusInicial);
  const [pago, setPago] = useState(centavosParaTexto(cobranca.pagoCentavos));
  const [dataPagamento, setDataPagamento] = useState(cobranca.dataPagamento ?? "");
  // Em aberto e imóvel desocupado: não há pagamento, então valor e data ficam desabilitados.
  const emAberto = status === "open" || status === "vacant";

  function escolherStatus(valor: string) {
    setStatus(valor);
    // Em aberto: valor e data não se aplicam (campos desabilitados e zerados).
    if (valor === "open" || valor === "vacant") {
      setPago("0,00");
      setDataPagamento("");
      return;
    }
    if (valor === "paid" && cobranca.pagoCentavos === 0 && pago.trim() === "0,00") setPago(centavosParaTexto(cobranca.totalCentavos));
  }

  return (
    <form action={acao} className="grid grid-cols-2 gap-3 rounded-xl bg-[#F6F8FC] p-3 md:grid-cols-5">
      <input type="hidden" name="id" value={cobranca.id} />
      <label className="flex flex-col gap-1 text-[13px] font-semibold">
        Vencimento
        <input type="date" name="vencimento" required defaultValue={cobranca.vencimento ?? ""} className="min-h-11 rounded-[10px] border border-[#A9B4C6] bg-white px-2" />
      </label>
      <label className="flex flex-col gap-1 text-[13px] font-semibold">
        Status
        <select name="status" value={status} onChange={(e) => escolherStatus(e.target.value)} className="min-h-11 rounded-[10px] border border-[#A9B4C6] bg-white px-2">
          <option value="open">Em aberto</option>
          <option value="overdue">Atrasado</option>
          <option value="paid">Pago</option>
          <option value="vacant">Imóvel Desocupado</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-[13px] font-semibold">
        Valor pago (R$)
        <input name="pago" inputMode="decimal" value={pago} disabled={emAberto} onChange={(e) => setPago(e.target.value)} className="min-h-11 rounded-[10px] border border-[#A9B4C6] bg-white px-2 tabular-nums disabled:bg-[#EEF1F6] disabled:text-muted" />
      </label>
      <label className="flex flex-col gap-1 text-[13px] font-semibold">
        Data do pagamento
        <input type="date" name="dataPagamento" value={dataPagamento} disabled={emAberto} onChange={(e) => setDataPagamento(e.target.value)} className="min-h-11 rounded-[10px] border border-[#A9B4C6] bg-white px-2 disabled:bg-[#EEF1F6] disabled:text-muted" />
      </label>
      <div className="flex flex-col justify-end gap-1">
        <button type="submit" disabled={enviando} className="min-h-11 rounded-[10px] bg-navy px-4 text-[14px] font-bold text-white disabled:opacity-60">
          {enviando ? "Salvando..." : "Salvar"}
        </button>
      </div>
      <p className="col-span-2 text-[12px] text-muted md:col-span-5">
        Total da cobrança: R$ {centavosParaTexto(cobranca.totalCentavos)}. Valor pago menor que o total vira Parcial automaticamente.
      </p>
      {estado?.erro ? <p role="alert" className="col-span-2 font-semibold text-[#8A1F1F] md:col-span-5">{estado.erro}</p> : null}
      {estado?.ok ? <p role="status" className="col-span-2 font-semibold text-[#1F5C36] md:col-span-5">{estado.ok}</p> : null}
    </form>
  );
}
