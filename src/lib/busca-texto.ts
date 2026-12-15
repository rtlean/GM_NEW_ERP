// Busca de texto sem diferenciar maiúsculas, minúsculas nem acentos (dez/2026).

export function normalizarBusca(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
}

export function contemTexto(valor: string, busca: string): boolean {
  const termo = normalizarBusca(busca);
  return termo === "" || normalizarBusca(valor).includes(termo);
}
