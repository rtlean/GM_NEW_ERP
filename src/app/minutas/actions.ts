"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { exigirAcesso, idUsuarioAtual, perfilAtual } from "@/lib/acesso";
import { anexarMinuta, excluirMinuta } from "@/lib/minutas";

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

/** Exclui de vez uma minuta (US-M.5). Só o administrador. */
export async function excluirMinutaAction(_anterior: EstadoMinuta, formData: FormData): Promise<EstadoMinuta> {
  await exigirAcesso("minutas");
  if ((await perfilAtual())?.role !== "admin") return { erro: "Só o administrador exclui minutas." };
  const usuarioId = await idUsuarioAtual();
  if (!usuarioId) return { erro: "Sua sessão expirou. Entre de novo." };

  const arquivoId = Number(formData.get("arquivoId"));
  if (!Number.isInteger(arquivoId) || arquivoId <= 0) return { erro: "Minuta inválida." };

  let locatarioId: number;
  try {
    locatarioId = await excluirMinuta({ arquivoId, usuarioId });
  } catch (erro) {
    return { erro: erro instanceof Error ? erro.message : "Não foi possível excluir a minuta." };
  }
  revalidatePath("/minutas");
  redirect(`/minutas?id=${locatarioId}&salvo=excluida`);
}
