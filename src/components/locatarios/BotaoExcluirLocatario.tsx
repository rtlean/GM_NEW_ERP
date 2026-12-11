"use client";

// Exclui o vínculo do locatário com todos os imóveis ativos. Pede confirmação; o histórico pago só sai das telas se marcado.
export function BotaoExcluirLocatario({ acao, tenantId }: { acao: (formData: FormData) => Promise<void>; tenantId: number }) {
  return (
    <form
      action={acao}
      onSubmit={(e) => {
        if (!window.confirm("Excluir este locatário dos imóveis? Os contratos ativos dele são encerrados e as cobranças em aberto canceladas. Nada é apagado do banco.")) e.preventDefault();
      }}
      className="flex flex-col gap-2"
    >
      <input type="hidden" name="tenantId" value={tenantId} />
      <label className="flex items-start gap-2 text-[14px] text-[#4F5B72]">
        <input type="checkbox" name="confirmouHistorico" value="sim" className="mt-1" />
        <span>Se houver cobranças pagas, confirmo que o histórico pode sair das telas (continua no banco).</span>
      </label>
      <button type="submit" className="min-h-11 self-start rounded-[10px] border border-[#E0A3A3] bg-white px-4 font-semibold text-[#9B1C1C]">
        Excluir locatário
      </button>
    </form>
  );
}
