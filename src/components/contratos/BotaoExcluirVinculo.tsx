"use client";

// Exclusão do vínculo do locatário com este imóvel. Pede confirmação; o histórico pago só sai das telas se marcado.
export function BotaoExcluirVinculo({ acao, contratoId }: { acao: (formData: FormData) => Promise<void>; contratoId: number }) {
  return (
    <form
      action={acao}
      onSubmit={(e) => {
        if (!window.confirm("Excluir o vínculo deste locatário com este imóvel? O contrato é encerrado e as cobranças em aberto são canceladas. Nada é apagado do banco.")) e.preventDefault();
      }}
      className="flex flex-col gap-3"
    >
      <input type="hidden" name="contratoId" value={contratoId} />
      <label className="flex items-start gap-2 text-[14px] text-muted">
        <input type="checkbox" name="confirmouHistorico" value="sim" className="mt-1" />
        <span>Se houver cobranças pagas, confirmo que o histórico pode sair das telas (continua no banco).</span>
      </label>
      <button type="submit" className="min-h-11 self-start rounded-[10px] border border-[#E0A3A3] bg-white px-4 font-semibold text-[#9B1C1C]">
        Excluir vínculo
      </button>
    </form>
  );
}
