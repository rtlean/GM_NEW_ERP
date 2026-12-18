"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirAcesso, idUsuarioAtual, perfilAtual } from "@/lib/acesso";
import { percentualParaBps } from "@/lib/contratos-regras";
import { definirTaxaDoContrato } from "@/lib/contratos";
import { validarLocador, type EntradaLocador } from "@/lib/cadastro-locador";
import { buscarLocadorPorDocumento, salvarLocador } from "@/lib/locadores-cadastro";

// Ação de cadastro e edição de locador. Confere o acesso no servidor antes de qualquer gravação.

export type EstadoLocador = {
  erroGeral?: string;
  erros?: Partial<Record<keyof EntradaLocador, string>>;
  duplicado?: { id: number; nome: string };
};

function lerEntrada(formData: FormData): EntradaLocador {
  const texto = (campo: string) => String(formData.get(campo) ?? "");
  return {
    nome: texto("nome"),
    documento: texto("documento"),
    email: texto("email"),
    cidade: texto("cidade"),
    uf: texto("uf"),
    whatsapp: texto("whatsapp"),
    taxa: texto("taxa"),
    formaRepasse: texto("formaRepasse"),
    tipoPix: texto("tipoPix"),
    chavePix: texto("chavePix"),
    banco: texto("banco"),
    codigoBanco: texto("codigoBanco"),
    agencia: texto("agencia"),
    conta: texto("conta"),
    tipoConta: texto("tipoConta"),
  };
}

export async function salvarLocadorAction(_anterior: EstadoLocador | undefined, formData: FormData): Promise<EstadoLocador> {
  await exigirAcesso("locadores");

  const idTexto = String(formData.get("id") ?? "");
  const id = idTexto ? Number(idTexto) : undefined;
  if (id !== undefined && (!Number.isInteger(id) || id <= 0)) return { erroGeral: "Locador inválido." };

  const resultado = validarLocador(lerEntrada(formData));
  if (!resultado.ok) return { erros: resultado.erros };

  let gravadoId: number;
  try {
    const existente = resultado.dados.document ? await buscarLocadorPorDocumento(resultado.dados.document, id) : null;
    if (existente) return { erros: { documento: `Já existe: ${existente.nome}` }, duplicado: existente };
    gravadoId = await salvarLocador(resultado.dados, id);
  } catch (erro) {
    return { erroGeral: erro instanceof Error ? erro.message : "Não foi possível salvar. Tente de novo." };
  }

  revalidatePath("/locadores");
  redirect(`/locadores?id=${gravadoId}&salvo=${id ? "editado" : "criado"}`);
}

/** US-4.10: cobra ou não a taxa de administração do imóvel e qual percentual. Só o administrador. */
export async function salvarTaxaDoContratoAction(contratoId: number, cobra: boolean, taxa: string): Promise<{ erro?: string } | undefined> {
  await exigirAcesso("locadores");
  if ((await perfilAtual())?.role !== "admin") return { erro: "Só o administrador altera a taxa." };
  const usuarioId = await idUsuarioAtual();
  if (!usuarioId) return { erro: "Sua sessão expirou. Entre de novo." };
  const lida = cobra ? percentualParaBps(taxa) : { ok: true as const, bps: 0 };
  if (!lida.ok) return { erro: lida.erro };
  try {
    await definirTaxaDoContrato({ contratoId, cobra, bps: lida.bps, usuarioId });
  } catch (erro) {
    return { erro: erro instanceof Error ? erro.message : "Não foi possível salvar." };
  }
  revalidatePath("/locadores");
  revalidatePath("/relatorio");
  revalidatePath("/repasses");
  return undefined;
}

