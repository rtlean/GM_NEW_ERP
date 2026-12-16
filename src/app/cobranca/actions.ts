"use server";

import { exigirAcesso, idUsuarioAtual } from "@/lib/acesso";
import { revalidatePath } from "next/cache";
import { reaisParaCentavos } from "@/lib/cadastro-imovel";
import { atualizarCobranca, gerarCobrancasDoMes, type ResumoGeracao } from "@/lib/cobrancas";
import { exigirRelatorioAberto } from "@/lib/fechamento-guarda";
import { competenciaValida } from "@/lib/lancamentos-regras";

export type EstadoGerar = { erro?: string; resumo?: ResumoGeracao & { competencia: string } } | undefined;

/** Gera as cobranças do mês que ainda não existem (US-4.1). Não altera nem apaga cobrança existente. */
export async function gerarCobrancasAction(_anterior: EstadoGerar, formData: FormData): Promise<EstadoGerar> {
  await exigirAcesso("cobranca");

  const competencia = String(formData.get("competencia") ?? "");
  if (!competenciaValida(competencia)) return { erro: "Escolha uma competência válida." };

  const usuarioId = await idUsuarioAtual();
  if (!usuarioId) return { erro: "Sua sessão expirou. Entre de novo." };

  try {
    const resumo = await gerarCobrancasDoMes({ competencia, usuarioId });
    return { resumo: { ...resumo, competencia } };
  } catch (erro) {
    return { erro: erro instanceof Error ? erro.message : "Não foi possível gerar as cobranças." };
  }
}

export type EstadoLinha = { erro?: string; ok?: string } | undefined;

/** Gera a cobrança de um contrato no mês, sem mexer nos outros (dez/2026). Admin e operacional. */
export async function gerarCobrancaContratoAction(_anterior: EstadoLinha, formData: FormData): Promise<EstadoLinha> {
  await exigirAcesso("cobranca");
  const contratoId = Number(formData.get("contratoId"));
  const ownerId = Number(formData.get("ownerId"));
  const competencia = String(formData.get("competencia") ?? "");
  if (!Number.isInteger(contratoId) || contratoId <= 0 || !Number.isInteger(ownerId) || ownerId <= 0 || !competenciaValida(competencia)) {
    return { erro: "Dados da cobrança inválidos." };
  }
  const usuarioId = await idUsuarioAtual();
  if (!usuarioId) return { erro: "Sua sessão expirou. Entre de novo." };
  try {
    await exigirRelatorioAberto(ownerId, competencia);
    const resumo = await gerarCobrancasDoMes({ competencia, usuarioId, contratoIds: [contratoId] });
    revalidatePath("/cobranca");
    if (resumo.criadas === 0) return { erro: "Este contrato já tem cobrança neste mês, ou o aluguel está zerado." };
    return { ok: "Cobrança gerada." };
  } catch (erro) {
    return { erro: erro instanceof Error ? erro.message : "Não foi possível gerar a cobrança." };
  }
}

/** Lança vencimento, data de pagamento, valor pago e status de uma cobrança (dez/2026). Admin e operacional. */
export async function atualizarCobrancaAction(_anterior: EstadoLinha, formData: FormData): Promise<EstadoLinha> {
  await exigirAcesso("cobranca");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) return { erro: "Cobrança inválida." };
  const pago = reaisParaCentavos(String(formData.get("pago") ?? "0"));
  if (!pago.ok) return { erro: pago.erro };
  const statusEscolhido = String(formData.get("status") ?? "");
  if (statusEscolhido !== "open" && statusEscolhido !== "overdue" && statusEscolhido !== "paid" && statusEscolhido !== "vacant") return { erro: "Escolha um status válido." };
  const dataPagamentoTexto = String(formData.get("dataPagamento") ?? "").trim();
  const usuarioId = await idUsuarioAtual();
  if (!usuarioId) return { erro: "Sua sessão expirou. Entre de novo." };
  try {
    const resultado = await atualizarCobranca({
      id,
      vencimento: String(formData.get("vencimento") ?? ""),
      dataPagamento: dataPagamentoTexto === "" ? null : dataPagamentoTexto,
      pagoCentavos: pago.valor,
      statusEscolhido,
      usuarioId,
    });
    revalidatePath("/cobranca");
    revalidatePath("/relatorio");
    return { ok: `Salvo. Status: ${resultado.status === "partial" ? "Parcial" : resultado.status === "paid" ? "Pago" : resultado.status === "overdue" ? "Atrasado" : resultado.status === "vacant" ? "Imóvel Desocupado" : "Em aberto"}.` };
  } catch (erro) {
    return { erro: erro instanceof Error ? erro.message : "Não foi possível salvar a cobrança." };
  }
}
