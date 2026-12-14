"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirAcesso, idUsuarioAtual, perfilAtual } from "@/lib/acesso";
import { competenciaValida } from "@/lib/lancamentos-regras";
import { podeMarcarConferencia, podeReabrirRelatorio } from "@/lib/relatorio-regras";
import { definirConferencia } from "@/lib/relatorio-conferencia";
import { fecharRelatorio, reabrirRelatorio } from "@/lib/relatorio-fechamento";
import { salvarObservacoes } from "@/lib/observacoes";

// Marcar ou desmarcar CONFERIDO (US-5.3). Só admin; o servidor confere o perfil antes de gravar.
export async function alterarConferenciaAction(formData: FormData): Promise<void> {
  await exigirAcesso("relatorio");
  if (!podeMarcarConferencia(await perfilAtual())) throw new Error("Só o administrador marca o relatório como conferido.");

  const ownerId = Number(formData.get("ownerId"));
  const competencia = String(formData.get("competencia") ?? "");
  const conferido = formData.get("conferido") === "sim";
  if (!Number.isInteger(ownerId) || ownerId <= 0 || !competenciaValida(competencia)) throw new Error("Dados da conferência inválidos.");

  const usuarioId = await idUsuarioAtual();
  if (!usuarioId) throw new Error("Sessão inválida. Entre de novo.");

  await definirConferencia({ ownerId, competencia, conferido, usuarioId });
  revalidatePath("/relatorio");
  redirect(`/relatorio?comp=${competencia}&dono=${ownerId}`);
}

// Fechar a competência do locador: grava a foto dos números e bloqueia alterações do mês (dez/2026).
export async function fecharRelatorioAction(formData: FormData): Promise<void> {
  await exigirAcesso("relatorio");
  const ownerId = Number(formData.get("ownerId"));
  const competencia = String(formData.get("competencia") ?? "");
  if (!Number.isInteger(ownerId) || ownerId <= 0 || !competenciaValida(competencia)) throw new Error("Dados do fechamento inválidos.");

  const usuarioId = await idUsuarioAtual();
  if (!usuarioId) throw new Error("Sessão inválida. Entre de novo.");

  await fecharRelatorio({ ownerId, competencia, usuarioId });
  revalidatePath("/relatorio");
  redirect(`/relatorio?comp=${competencia}&dono=${ownerId}`);
}

// Reabrir só o administrador. O servidor confere o perfil antes de gravar.
export async function reabrirRelatorioAction(formData: FormData): Promise<void> {
  await exigirAcesso("relatorio");
  if (!podeReabrirRelatorio(await perfilAtual())) throw new Error("Só o administrador reabre o relatório.");

  const ownerId = Number(formData.get("ownerId"));
  const competencia = String(formData.get("competencia") ?? "");
  if (!Number.isInteger(ownerId) || ownerId <= 0 || !competenciaValida(competencia)) throw new Error("Dados do fechamento inválidos.");

  const usuarioId = await idUsuarioAtual();
  if (!usuarioId) throw new Error("Sessão inválida. Entre de novo.");

  await reabrirRelatorio({ ownerId, competencia, usuarioId });
  revalidatePath("/relatorio");
  redirect(`/relatorio?comp=${competencia}&dono=${ownerId}`);
}

// Observações manuais do mês (dez/2026). Mês fechado é recusado pelo servidor.
export async function salvarObservacoesAction(formData: FormData): Promise<void> {
  await exigirAcesso("relatorio");
  const ownerId = Number(formData.get("ownerId"));
  const competencia = String(formData.get("competencia") ?? "");
  if (!Number.isInteger(ownerId) || ownerId <= 0 || !competenciaValida(competencia)) throw new Error("Dados das observações inválidos.");

  const usuarioId = await idUsuarioAtual();
  if (!usuarioId) throw new Error("Sessão inválida. Entre de novo.");

  await salvarObservacoes({ ownerId, competencia, texto: String(formData.get("texto") ?? ""), usuarioId });
  revalidatePath("/relatorio");
  redirect(`/relatorio?comp=${competencia}&dono=${ownerId}`);
}
