"use server";

import { redirect } from "next/navigation";
import { criarClienteSessao } from "@/lib/supabase/sessao";
import { exigirTrocaDeSenha } from "@/lib/usuarios";

// Valida o link de recuperação quando a pessoa clica no botão da página de confirmação.
export async function confirmarRecuperacaoAction(formData: FormData) {
  const tokenHash = String(formData.get("token_hash") ?? "");
  if (!tokenHash) redirect("/login?modo=esqueci&erro=link");

  const supabase = await criarClienteSessao();
  const { error } = await supabase.auth.verifyOtp({ type: "recovery", token_hash: tokenHash });
  if (error) redirect("/login?modo=esqueci&erro=link");

  const { data } = await supabase.auth.getUser();
  if (!data.user?.email) redirect("/login?modo=esqueci&erro=link");
  await exigirTrocaDeSenha(data.user.email);
  redirect("/trocar-senha");
}
