import { NextResponse, type NextRequest } from "next/server";
import { criarClienteSessao } from "@/lib/supabase/sessao";
import { exigirTrocaDeSenha } from "@/lib/usuarios";

// Link de recuperação de senha enviado por e-mail. Cria a sessão, marca a troca obrigatória e leva para "Escolha sua senha".
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const tipo = searchParams.get("type");
  const falha = () => NextResponse.redirect(new URL("/login?modo=esqueci&erro=link", origin));

  const supabase = await criarClienteSessao();
  let erro: unknown = null;
  if (code) {
    ({ error: erro } = await supabase.auth.exchangeCodeForSession(code));
  } else if (tokenHash && tipo === "recovery") {
    ({ error: erro } = await supabase.auth.verifyOtp({ type: "recovery", token_hash: tokenHash }));
  } else {
    return falha();
  }
  if (erro) return falha();

  const { data } = await supabase.auth.getUser();
  if (!data.user?.email) return falha();
  await exigirTrocaDeSenha(data.user.email);
  return NextResponse.redirect(new URL("/trocar-senha", origin));
}
