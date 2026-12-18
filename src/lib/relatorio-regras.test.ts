import { describe, expect, it } from "vitest";
import { aluguelPago, classificarCategoria, imoveisForaDoRelatorio, formatarDocumento, montarLinhaLocatario, montarRateio, resumoRelatorio, rotuloStatus, taxaDaLinha, type CobrancaRelatorio, type DespesaRelatorio } from "./relatorio-regras";
import { competenciasAnteriores, variacaoBps, razaoBps } from "./relatorio-regras";

const cobranca = (over: Partial<CobrancaRelatorio> = {}): CobrancaRelatorio => ({
  contratoId: 1, locatario: "Inquilino A", imovel: "Casa 1", imovelId: 10, aluguelCentavos: 100000, pagoCentavos: 100000,
  pendenciaCentavos: 0, multaCentavos: 0, vencimento: "2026-11-10", dataPagamento: "2026-11-09", status: "paid", ...over,
});

describe("aluguel pago e taxa", () => {
  it("pagamento abate primeiro o aluguel", () => {
    expect(aluguelPago(120000, 100000)).toBe(100000);
    expect(aluguelPago(60000, 100000)).toBe(60000);
  });
  it("taxa de 10% sobre o aluguel pago, arredondada ao centavo", () => {
    expect(taxaDaLinha(185000, 1000)).toBe(18500);
    expect(taxaDaLinha(123455, 1000)).toBe(12346);
  });
  it("taxa 0% (acordo do locador) gera taxa zero", () => {
    expect(taxaDaLinha(100000, 0)).toBe(0);
  });
});

describe("imoveisForaDoRelatorio", () => {
  it("deixa de fora só imóveis cujos contratos estão desmarcados", () => {
    const fora = imoveisForaDoRelatorio([
      { propertyId: 1, incluidoNoRelatorio: false },
      { propertyId: 2, incluidoNoRelatorio: true },
      { propertyId: 3, incluidoNoRelatorio: false },
      { propertyId: 3, incluidoNoRelatorio: true },
    ]);
    expect([...fora]).toEqual([1]);
  });
});

describe("classificarCategoria", () => {
  it("reconhece os nomes do banco, com ou sem acento e maiúscula", () => {
    expect(classificarCategoria("Água")).toBe("agua");
    expect(classificarCategoria("Consumo de Luz")).toBe("luz");
    expect(classificarCategoria("Energia")).toBe("luz");
    expect(classificarCategoria("PINTURA")).toBe("pintura");
    expect(classificarCategoria("Condomínio")).toBe("limpeza");
    expect(classificarCategoria("Seguro")).toBe("seguro");
    expect(classificarCategoria("IPTU")).toBe("outra");
  });
});

describe("montarLinhaLocatario", () => {
  it("seguros ficam zerados e pintura vem das despesas do imóvel cobradas do inquilino", () => {
    const despesas: DespesaRelatorio[] = [{ categoria: "pintura", valorCentavos: 5000, imovelId: 10, cobrarDe: "tenant" }];
    const l = montarLinhaLocatario(cobranca(), 1, 1000, despesas);
    expect(l.seguroImovelCentavos).toBe(0);
    expect(l.seguroFiancaCentavos).toBe(0);
    expect(l.pinturaCentavos).toBe(5000);
  });
  it("total da linha = valor pago menos taxa; boleto = aluguel mais multa", () => {
    const l = montarLinhaLocatario(cobranca({ pagoCentavos: 100000, multaCentavos: 2000 }), 1, 1000, []);
    expect(l.taxaCentavos).toBe(10000);
    expect(l.totalCentavos).toBe(90000);
    expect(l.boletoCentavos).toBe(102000);
  });
  it("US-4.10: imóvel sem taxa e imóvel com 8% no mesmo locador de 10%", () => {
    const linhas = [
      montarLinhaLocatario(cobranca(), 1, 0, []),
      montarLinhaLocatario(cobranca({ contratoId: 2 }), 2, 800, []),
      montarLinhaLocatario(cobranca({ contratoId: 3 }), 3, 1000, []),
    ];
    expect(linhas.map((l) => l.taxaCentavos)).toEqual([0, 8000, 10000]);
    expect(linhas.map((l) => l.taxaBps)).toEqual([0, 800, 1000]);
    expect(resumoRelatorio(linhas, [], 0).totalTaxas).toBe(18000);
  });
});

describe("montarRateio", () => {
  it("separa água, luz e limpeza; valor pago para o rateio é o que passa do aluguel", () => {
    const despesas: DespesaRelatorio[] = [
      { categoria: "agua", valorCentavos: 3000, imovelId: 10, cobrarDe: "tenant" },
      { categoria: "luz", valorCentavos: 16387, imovelId: 10, cobrarDe: "tenant" },
    ];
    const r = montarRateio(cobranca({ pagoCentavos: 120000 }), 1, despesas);
    expect(r.aguaCentavos).toBe(3000);
    expect(r.luzCentavos).toBe(16387);
    expect(r.valorPagoCentavos).toBe(20000);
    expect(r.totalCentavos).toBe(119387);
  });
});

describe("resumoRelatorio", () => {
  it("soma previsto, recebido e taxa; a pagar desconta taxa e despesas do locador", () => {
    const linhas = [
      montarLinhaLocatario(cobranca({ aluguelCentavos: 200000, pagoCentavos: 200000 }), 1, 1000, []),
      montarLinhaLocatario(cobranca({ contratoId: 2, aluguelCentavos: 100000, pagoCentavos: 0, pendenciaCentavos: 100000, status: "open", dataPagamento: null }), 2, 1000, []),
    ];
    const r = resumoRelatorio(linhas, [], 5000);
    expect(r.totalPrevisto).toBe(300000);
    expect(r.totalRecebido).toBe(200000);
    expect(r.totalPendente).toBe(100000);
    expect(r.totalTaxas).toBe(20000);
    expect(r.totalAPagar).toBe(175000);
    expect(r.adimplentes).toBe(1);
    expect(r.comPendencias).toBe(1);
  });
  it("taxa 0% mantém o repasse igual ao recebido menos despesas", () => {
    const linhas = [montarLinhaLocatario(cobranca({ pagoCentavos: 2980800, aluguelCentavos: 2980800 }), 1, 0, [])];
    expect(resumoRelatorio(linhas, [], 0).totalAPagar).toBe(2980800);
  });
  it("repasse parte do total arrecadado: inclui pintura, água, luz e limpeza; taxa só sobre o aluguel", () => {
    const linha = { ...montarLinhaLocatario(cobranca({ aluguelCentavos: 200000, pagoCentavos: 200000 }), 1, 1000, []), pinturaCentavos: 23333 };
    const rateio = [{ numero: 1, inquilino: "x", inquilinoDocumento: null, aluguelCentavos: 0, aguaCentavos: 1000, luzCentavos: 2000, limpezaCentavos: 500, outrasCentavos: 0, valorPagoCentavos: 0, totalCentavos: 0 }];
    const r = resumoRelatorio([linha], rateio, 0);
    expect(r.totalArrecadado).toBe(226833);
    expect(r.totalTaxas).toBe(20000);
    expect(r.totalAPagar).toBe(206833);
  });
  it("taxa total é a soma das taxas das linhas: o PDF fecha sem diferença de centavo", () => {
    // R$ 1.234,55 a 10% = 123,455 → cada linha arredonda para R$ 123,46; a soma é R$ 246,92 (e não 246,91).
    const linhas = [1, 2].map((n) => montarLinhaLocatario(cobranca({ contratoId: n, aluguelCentavos: 123455, pagoCentavos: 123455 }), n, 1000, []));
    const r = resumoRelatorio(linhas, [], 0);
    expect(r.totalTaxas).toBe(linhas[0].taxaCentavos + linhas[1].taxaCentavos);
    expect(r.totalTaxas).toBe(24692);
    expect(r.totalAPagar).toBe(246910 - 24692);
  });
});

describe("rotuloStatus", () => {
  it("traduz o status do banco", () => {
    expect(rotuloStatus("overdue")).toBe("Atrasado");
    expect(rotuloStatus("paid")).toBe("Pago");
  });
});


describe("desempenho do relatório", () => {
  it("lista competências anteriores em ordem, cruzando o ano", () => {
    expect(competenciasAnteriores("2026-11", 3)).toEqual(["2026-08", "2026-09", "2026-10"]);
    expect(competenciasAnteriores("2026-02", 3)).toEqual(["2025-11", "2025-12", "2026-01"]);
  });

  it("calcula variação em relação ao mês anterior e devolve null sem base", () => {
    expect(variacaoBps(8230000, 10000000)).toBe(-1770);
    expect(variacaoBps(100, 0)).toBeNull();
  });

  it("calcula razão em basis points e devolve null sem total", () => {
    expect(razaoBps(2980800, 4302800)).toBe(6928);
    expect(razaoBps(1, 0)).toBeNull();
  });
});

import { cidadeComUf, podeMarcarConferencia } from "./relatorio-regras";

describe("cabeçalho e conferência", () => {
  it("monta Cidade / UF e fica vazio sem cidade", () => {
    expect(cidadeComUf("Colatina", "ES")).toBe("Colatina / ES");
    expect(cidadeComUf("Colatina", null)).toBe("Colatina");
    expect(cidadeComUf(null, "ES")).toBe("");
  });

  it("só admin pode marcar a conferência", () => {
    expect(podeMarcarConferencia({ role: "admin" })).toBe(true);
    expect(podeMarcarConferencia({ role: "user" })).toBe(false);
    expect(podeMarcarConferencia(null)).toBe(false);
  });
});

import { dataHoraTexto } from "./relatorio-regras";

describe("data da conferência", () => {
  it("mostra a data e hora no fuso de São Paulo", () => {
    expect(dataHoraTexto("2026-11-21T17:20:00.000Z")).toBe("21/11/2026 14:20");
  });
});


describe("formatarDocumento", () => {
  it("formata CPF com máscara", () => {
    expect(formatarDocumento("52998224725")).toBe("529.982.247-25");
  });

  it("formata CNPJ com máscara", () => {
    expect(formatarDocumento("11222333000181")).toBe("11.222.333/0001-81");
  });

  it("aceita documento já com máscara", () => {
    expect(formatarDocumento("529.982.247-25")).toBe("529.982.247-25");
  });

  it("vazio vira traço", () => {
    expect(formatarDocumento(null)).toBe("—");
    expect(formatarDocumento("  ")).toBe("—");
  });

  it("documento de tamanho inesperado sai como foi cadastrado", () => {
    expect(formatarDocumento("12345")).toBe("12345");
  });
});

describe("documento do locatário nas linhas do relatório", () => {
  it("copia o documento para a linha do quadro e do rateio", () => {
    const c = cobranca({ locatarioDocumento: "52998224725" });
    expect(montarLinhaLocatario(c, 1, 1000, []).locatarioDocumento).toBe("52998224725");
    expect(montarRateio(c, 1, []).inquilinoDocumento).toBe("52998224725");
  });
});

describe("crédito do locador (US-4.11)", () => {
  it("soma no total arrecadado e o líquido fica igual ao da conta antiga (crédito como despesa negativa)", () => {
    const linhas = [montarLinhaLocatario(cobranca({ aluguelCentavos: 100000, pagoCentavos: 100000 }), 1, 1000, [])];
    const novo = resumoRelatorio(linhas, [], 5000, 20000);
    const antigo = resumoRelatorio(linhas, [], 5000 - 20000);
    expect(novo.totalCreditosDoLocador).toBe(20000);
    expect(novo.totalArrecadado).toBe(120000);
    expect(novo.totalDespesasDoLocador).toBe(5000);
    expect(novo.totalAPagar).toBe(antigo.totalAPagar);
    expect(novo.totalTaxas).toBe(10000);
  });
});

