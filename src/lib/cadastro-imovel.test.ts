import { describe, expect, it } from "vitest";
import { chaveEndereco, paraEntrada, reaisParaCentavos, validarImovel, type EntradaImovel, type LinhaImovel } from "./cadastro-imovel";

const base: EntradaImovel = {
  ownerId: "19",
  nome: "Apto 101",
  tipo: "Apartamento",
  finalidade: "Locação",
  situacao: "vacant",
  cep: "29700-000",
  endereco: "Rua Inêz Francisqueto Quitiba",
  numero: "120",
  complemento: "",
  bairro: "Centro",
  cidade: "Linhares",
  uf: "es",
  matricula: "",
  inscricaoIptu: "",
  quartos: "",
  suites: "",
  banheiros: "",
  vagas: "",
  temSala: "",
  temCozinha: "",
  temAreaServico: "",
  andar: "",
  mobilia: "",
  pets: "",
  comodidades: [],
  aluguel: "1.200,50",
  valorVenda: "",
  condominio: "",
  iptu: "",
};

describe("reaisParaCentavos", () => {
  it("converte valor com milhar e centavos", () => {
    expect(reaisParaCentavos("1.200,50")).toEqual({ ok: true, valor: 120050 });
  });
  it("vazio vira zero", () => {
    expect(reaisParaCentavos("")).toEqual({ ok: true, valor: 0 });
  });
  it("recusa texto", () => {
    expect(reaisParaCentavos("mil").ok).toBe(false);
  });
  it("ponto com centavos vira centavos, não milhar", () => {
    expect(reaisParaCentavos("600.56")).toEqual({ ok: true, valor: 60056 });
    expect(reaisParaCentavos("1.200")).toEqual({ ok: true, valor: 120000 });
  });
});

describe("validarImovel", () => {
  it("aceita imóvel com locador, endereço e aluguel", () => {
    const r = validarImovel(base);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.dados.owner_id).toBe(19);
      expect(r.dados.state).toBe("ES");
      expect(r.dados.zip_code).toBe("29700000");
      expect(r.dados.rent_cents).toBe(120050);
      expect(r.dados.occupancy_status).toBe("vacant");
      expect(r.dados.sale_value_cents).toBeNull();
    }
  });

  it("exige locador e nome de identificação", () => {
    const r = validarImovel({ ...base, ownerId: "", nome: "  " });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.erros.ownerId).toBeDefined();
      expect(r.erros.nome).toBeDefined();
    }
  });

  it("endereço, cidade, UF, tipo e situação são opcionais", () => {
    const r = validarImovel({ ...base, endereco: "", cidade: "", uf: "", tipo: "", situacao: "" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.dados.address).toBe("");
      expect(r.dados.city).toBe("");
      expect(r.dados.state).toBe("");
      expect(r.dados.occupancy_status).toBe("vacant");
    }
  });

  it("uma UF preenchida com erro ainda é recusada", () => {
    expect(validarImovel({ ...base, uf: "E" }).ok).toBe(false);
  });

  it("aceita 'Locado' e 'Desocupado' escolhidos à mão", () => {
    expect(validarImovel({ ...base, situacao: "occupied" }).ok).toBe(true);
    const r = validarImovel({ ...base, situacao: "vacant" });
    expect(r.ok && r.dados.occupancy_status).toBe("vacant");
  });

  it("recusa situações antigas (Vendido e Em manutenção)", () => {
    expect(validarImovel({ ...base, situacao: "sold" }).ok).toBe(false);
    expect(validarImovel({ ...base, situacao: "maintenance" }).ok).toBe(false);
  });

  it("CEP incompleto é recusado", () => {
    expect(validarImovel({ ...base, cep: "29700" }).ok).toBe(false);
  });

  it("aceita tipo Consultório", () => {
    const r = validarImovel({ ...base, situacao: "vacant", tipo: "Consultório" });
    expect(r.ok && r.dados.occupancy_status).toBe("vacant");
  });

  it("grava quantidades, cômodos e valores opcionais", () => {
    const r = validarImovel({
      ...base,
      quartos: "2",
      suites: "1",
      banheiros: "2",
      vagas: "1",
      temSala: "sim",
      temAreaServico: "sim",
      valorVenda: "250.000",
      condominio: "350",
      iptu: "1.200,00",
      comodidades: ["Elevador", "Inventada"],
      mobilia: "Mobiliado",
      pets: "Sim",
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.dados.bedrooms).toBe(2);
      expect(r.dados.has_sala).toBe(true);
      expect(r.dados.has_cozinha).toBe(false);
      expect(r.dados.has_area_servico).toBe(true);
      expect(r.dados.sale_value_cents).toBe(25000000);
      expect(r.dados.condominium_cents).toBe(35000);
      expect(r.dados.iptu_cents).toBe(120000);
      expect(r.dados.amenities).toEqual(["Elevador"]);
    }
  });

  it("recusa números inválidos", () => {
    const r = validarImovel({ ...base, quartos: "dois" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.erros.quartos).toBeDefined();
    }
  });
});

describe("paraEntrada", () => {
  it("converte a linha do banco para o formulário", () => {
    const linha: LinhaImovel = {
      owner_id: 19, name: "Sala 08", type: "Sala comercial", finality: "Locação", occupancy_status: "vacant",
      zip_code: "29700000", address: "Rua X", numero: "1", complemento: null, bairro: "Centro", city: "Linhares", state: "ES",
      matricula: "123", iptu_registration: "456", bedrooms: 2, suites: null, bathrooms: 1, parking_spots: null,
      has_sala: true, has_cozinha: false, has_area_servico: true, floor: null, furnishing: "Mobiliado", pets_allowed: "Sim", amenities: ["Elevador"],
      rent_cents: 120050, sale_value_cents: null, condominium_cents: null, iptu_cents: 99000,
    };
    const e = paraEntrada(linha);
    expect(e.aluguel).toBe("1.200,50");
    expect(e.temSala).toBe("sim");
    expect(e.temCozinha).toBe("");
    expect(e.temAreaServico).toBe("sim");
    expect(e.iptu).toBe("990,00");
    expect(e.comodidades).toEqual(["Elevador"]);
  });
});

describe("chaveEndereco", () => {
  it("considera iguais endereços que diferem só em maiúscula, acento e espaços", () => {
    expect(chaveEndereco("Av.  14 de Setembro", "701")).toBe(chaveEndereco("AV. 14 DE SETEMBRO ", " 701"));
    expect(chaveEndereco("Rua São João", "10")).toBe(chaveEndereco("RUA SAO JOAO", "10"));
  });
  it("separa o mesmo endereço com número diferente", () => {
    expect(chaveEndereco("Av. 14 de Setembro", "701")).not.toBe(chaveEndereco("Av. 14 de Setembro", "702"));
  });
  it("apartamentos diferentes no mesmo endereço e número não são duplicados", () => {
    expect(chaveEndereco("Av. 14 de Setembro", "701", "Apto 101")).not.toBe(chaveEndereco("Av. 14 de Setembro", "701", "Apto 201"));
  });
  it("mesmo apartamento, escrito com caixa e espaços diferentes, é duplicado", () => {
    expect(chaveEndereco("Av. 14 de Setembro", "701", "APTO  201")).toBe(chaveEndereco("AV. 14 DE SETEMBRO", "701", "apto 201"));
  });
  it("trata número vazio como vazio", () => {
    expect(chaveEndereco("Rua A", null)).toBe(chaveEndereco("Rua A", ""));
  });
});
