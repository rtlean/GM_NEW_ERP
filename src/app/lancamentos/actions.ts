"use server";

import { redirect } from "next/navigation";
import { exigirAcesso, idUsuarioAtual, perfilAtual } from "@/lib/acesso";
import { excluirLancamento, gravarLancamento, listarCategorias } from "@/lib/lancamentos";
import { competenciaValida, validarLancamento, type EntradaLancamento } from "@/lib/lancamentos-regras";

export type EstadoLancamento = { erro?: string; erros?: Partial<Record<keyof EntradaLancamento, string>> } | undefined;

/** Cria ou edita uma despesa do locador (US-4.4). */
export async function gravarLancamentoAction(_anterior: EstadoLancamento, formData: FormData): Promise<EstadoLancamento> {
  await exigirAcesso("lancamentos");

  const ownerId = Number(formData.get("ownerId"));
  const competencia = String(formData.get("competencia") ?? "");
  if (!Number.isInteger(ownerId) || ownerId <= 0) return { erro: "Escolha um locador." };
  if (!competenciaValida(competencia)) return { erro: "Competência inválida." };

  const editandoRaw = String(formData.get("lancamentoId") ?? "");
  const lancamentoId = editandoRaw === "" ? undefined : Number(editandoRaw);
  if (lancamentoId !== undefined && (!Number.isInteger(lancamentoId) || lancamentoId <= 0)) return { erro: "Lançamento inválido." };

  const categoriasAtivas = (await listarCategorias()).map((c) => c.id);
  const resultado = validarLancamento(
    {
      categoriaId: String(formData.get("categoriaId") ?? ""),
      imovelId: String(formData.get("imovelId") ?? ""),
      valor: String(formData.get("valor") ?? ""),
      data: String(formData.get("data") ?? ""),
      cobrarDe: String(formData.get("cobrarDe") ?? ""),
      descricao: String(formData.get("descricao") ?? ""),
      observacao: String(formData.get("observacao") ?? ""),
    },
    categoriasAtivas,
  );
  if (!resultado.ok) return { erro: "Confira os campos destacados.", erros: resultado.erros };

  const usuarioId = await idUsuarioAtual();
  if (!usuarioId) return { erro: "Sua sessão expirou. Entre de novo." };

  let id: number;
  try {
    id = await gravarLancamento({ ownerId, competencia, dados: resultado.dados, usuarioId, lancamentoId });
  } catch (erro) {
    return { erro: erro instanceof Error ? erro.message : "Não foi possível gravar o lançamento." };
  }
  redirect(`/lancamentos?locador=${ownerId}&comp=${competencia}&salvo=${lancamentoId === undefined ? "novo" : "editado"}&id=${id}`);
}

/** Exclui (lógico) uma despesa do locador. Só o administrador pode excluir. */
export async function excluirLancamentoAction(formData: FormData): Promise<void> {
  await exigirAcesso("lancamentos");
  const perfil = await perfilAtual();
  if (perfil?.role !== "admin") throw new Error("Só o administrador pode excluir lançamentos.");

  const ownerId = Number(formData.get("ownerId"));
  const competencia = String(formData.get("competencia") ?? "");
  const lancamentoId = Number(formData.get("lancamentoId"));
  if (!Number.isInteger(ownerId) || ownerId <= 0) throw new Error("Escolha um locador.");
  if (!competenciaValida(competencia)) throw new Error("Competência inválida.");
  if (!Number.isInteger(lancamentoId) || lancamentoId <= 0) throw new Error("Lançamento inválido.");

  const usuarioId = await idUsuarioAtual();
  if (!usuarioId) redirect("/login");

  await excluirLancamento(ownerId, competencia, lancamentoId, usuarioId);
  redirect(`/lancamentos?locador=${ownerId}&comp=${competencia}&salvo=excluido`);
}
