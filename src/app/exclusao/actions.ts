"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { idUsuarioAtual, perfilAtual } from "@/lib/acesso";
import { excluirDefinitivo } from "@/lib/exclusao";
import { DESTINO_EXCLUSAO } from "@/lib/exclusao-regras";

export type EstadoExclusao = { erro: string } | undefined;

/** Exclusão definitiva com confirmação na tela. Só administrador. Tabela e destino vêm de lista fixa, nunca do texto enviado. */
export async function excluirRegistroAction(_estado: EstadoExclusao, formData: FormData): Promise<EstadoExclusao> {
  const perfil = await perfilAtual();
  if (!perfil || perfil.role !== "admin") return { erro: "Só o administrador pode excluir." };

  const tabela = String(formData.get("tabela") ?? "");
  const id = Number(formData.get("id"));
  if (!(tabela in DESTINO_EXCLUSAO) || !Number.isInteger(id) || id <= 0) return { erro: "Registro inválido." };

  const usuarioId = await idUsuarioAtual();
  if (usuarioId === null) return { erro: "Sessão inválida. Entre de novo." };

  const resultado = await excluirDefinitivo(tabela, id, usuarioId);
  if ("erro" in resultado) return { erro: resultado.erro };

  revalidatePath("/", "layout");
  redirect(DESTINO_EXCLUSAO[tabela]);
}
