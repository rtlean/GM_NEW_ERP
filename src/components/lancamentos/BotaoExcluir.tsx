"use client";

// Botão "Excluir" de uma despesa. Pede confirmação antes de enviar. A exclusão é definitiva.
export function BotaoExcluir({
  acao,
  ownerId,
  competencia,
  lancamentoId,
}: {
  acao: (formData: FormData) => Promise<void>;
  ownerId: number;
  competencia: string;
  lancamentoId: number;
}) {
  return (
    <form
      action={acao}
      onSubmit={(e) => {
        if (!window.confirm("Excluir esta despesa de vez? Esta exclusão é definitiva e não tem como desfazer.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="ownerId" value={ownerId} />
      <input type="hidden" name="competencia" value={competencia} />
      <input type="hidden" name="lancamentoId" value={lancamentoId} />
      <button type="submit" className="flex min-h-11 items-center rounded-[10px] border border-[#E0A3A3] bg-white px-3 text-[14px] font-medium text-[#9B1C1C]">
        Excluir
      </button>
    </form>
  );
}
