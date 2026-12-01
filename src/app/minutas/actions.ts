"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { exigirAcesso, idUsuarioAtual, perfilAtual } from "@/lib/acesso";
import { anexarMinuta, definirArquivamento } from "@/lib/minutas";

export type EstadoMinuta = { erro?: string } | undefined;

/** Anexa uma nova minuta (.docx) do locatário. Admin → aguardando; operacional → preenchida. */
export async function anexarMinutaAction(_anterior: EstadoMinuta, formData: FormData): Promise<EstadoMinuta> {
  await exigirAcesso("minutas");

  const locatarioId = Number(formData.get("locatarioId"));
  if (!Number.isInteger(locatarioId) || locatarioId <= 0) return { erro: "Locatário inválido." };

  const arquivo = formData.get("arquivo");
  if (!(arquivo instanceof File) || arquivo.size === 0) return { erro: "Escolha um arquivo Word (.docx)." };

  const [usuarioId, perfil] = await Promise.all([idUsuarioAtual(), perfilAtual()]);
  if (!usuarioId || !perfil) return { erro: "Sua sessão expirou. Entre de novo." };

  let situacao: string;
  try {
    situacao = await anexarMinuta({ locatarioId, arquivo, usuarioId, papel: perfil.role });
  } catch (erro) {
    return { erro: erro instanceof Error ? erro.message : "Não foi possível anexar a minuta." };
  }
  const voltar = String(formData.get("voltar") ?? "");
  const destino = new URLSearchParams(voltar.startsWith("?") ? voltar.slice(1) : "");
  destino.set("salvo", situacao);
  destino.set("id", String(locatarioId));
  redirect(`/minutas?${destino.toString()}`);
}

/** Arquiva ou restaura uma minuta. Só administrador. Nada é apagado. */
export async function alterarArquivamentoAction(formData: FormData): Promise<void> {
  await exigirAcesso("minutas");
  const perfil = await perfilAtual();
  const usuarioId = await idUsuarioAtual();
  if (!perfil || !usuarioId) redirect("/login");
  if (perfil.role !== "admin") throw new Error("Só o administrador pode arquivar ou restaurar minutas.");

  const arquivoId = Number(formData.get("arquivoId"));
  if (!Number.isInteger(arquivoId) || arquivoId <= 0) throw new Error("Minuta inválida.");
  const arquivar = formData.get("acao") === "arquivar";

  const locatarioId = await definirArquivamento({ arquivoId, usuarioId, arquivar });
  revalidatePath("/minutas");
  redirect(`/minutas?id=${locatarioId}`);
}
