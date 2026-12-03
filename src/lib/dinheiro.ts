// Dinheiro sempre em centavos (inteiro). Só converte para texto na hora de mostrar.

/** 1234500 centavos → "R$ 12.345,00". */
export function formatarReais(centavos: number): string {
  const valor = (centavos / 100).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `R$ ${valor}`;
}

/** Texto do campo a partir de centavos, para editar: 250000 → "2.500,00". */
export function centavosParaCampo(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Enquanto digita: "1200" → "1.200", "1200,5" → "1.200,5". Mantém só dígitos, uma vírgula e até 2 casas. */
export function mascararValor(digitado: string): string {
  let texto = digitado.replace(/[^\d,.]/g, "");
  // Ponto seguido de 1 ou 2 números ("600.56") é separador de centavos; com 3 números ("1.200") é milhar.
  if (!texto.includes(",")) texto = texto.replace(/\.(?=\d{1,2}$)/, ",");
  const [inteiro = "", ...decimais] = texto.split(",");
  const grupos = inteiro.replace(/\./g, "").replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return texto.includes(",") ? `${grupos},${decimais.join("").replace(/[.,]/g, "").slice(0, 2)}` : grupos;
}

/** Ao sair do campo: "1200" → "1.200,00", ",5" → "0,50". Campo vazio continua vazio. */
export function completarValor(texto: string): string {
  const valor = mascararValor(texto);
  if (!valor) return "";
  const [inteiro, decimais = ""] = valor.split(",");
  return `${inteiro || "0"},${decimais.padEnd(2, "0")}`;
}
