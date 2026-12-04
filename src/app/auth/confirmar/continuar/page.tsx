import { redirect } from "next/navigation";
import { confirmarRecuperacaoAction } from "./actions";

// Página de confirmação do link de redefinição de senha: a validação só acontece com o clique no botão.
export default async function ConfirmarRecuperacaoPage({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string }>;
}) {
  const { token_hash: tokenHash } = await searchParams;
  if (!tokenHash) redirect("/login?modo=esqueci&erro=link");

  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-6">
      <div className="flex w-full max-w-[400px] flex-col gap-5">
        <h1 className="text-[28px] font-extrabold leading-tight text-navy">Redefinir senha</h1>
        <p className="text-muted">Clique no botão abaixo para continuar e criar sua nova senha.</p>
        <form action={confirmarRecuperacaoAction}>
          <input type="hidden" name="token_hash" value={tokenHash} />
          <button type="submit" className="min-h-12 w-full rounded-[10px] bg-navy px-4 font-bold text-white">
            Continuar
          </button>
        </form>
      </div>
    </main>
  );
}
