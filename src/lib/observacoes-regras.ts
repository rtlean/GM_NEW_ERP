// Regra pura das observações do relatório mensal (dez/2026). Sem acesso ao banco.
export const MAXIMO_CARACTERES_OBSERVACAO = 2000;

export type ResultadoObservacao = { ok: true; texto: string } | { ok: false; erro: string };

/** Limpa o texto: tira espaços das pontas. Vazio é permitido (apaga a observação). */
export function normalizarObservacao(entrada: string): ResultadoObservacao {
  const texto = entrada.trim();
  if (texto.length > MAXIMO_CARACTERES_OBSERVACAO) {
    return { ok: false, erro: `As observações podem ter até ${MAXIMO_CARACTERES_OBSERVACAO.toLocaleString("pt-BR")} caracteres.` };
  }
  return { ok: true, texto };
}
