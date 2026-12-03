"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { CampoValor } from "@/components/campo-valor";
import { salvarImovelAction, type EstadoImovel } from "@/app/imoveis/actions";
import { COMODIDADES, FINALIDADES, MOBILIAS, OPCOES_PETS, SITUACOES_DO_CADASTRO, TIPOS_DE_IMOVEL, type EntradaImovel } from "@/lib/cadastro-imovel";

type Opcao = { id: number; nome: string };
type Props = { inicial: EntradaImovel; opcoes: Opcao[]; id?: number; titulo: string; falta: string; salvo: boolean; codigoSalvo?: string; };

const entrada = "min-h-11 rounded-[10px] border border-[#A9B4C6] bg-white px-3 text-[#0E1B33]";
const ABAS = ["Identificação", "Características", "Comodidades", "Valores e vínculos"] as const;

function Campo({ rotulo, erro, children, className = "" }: { rotulo: string; erro?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1 ${className}`}>
      <span className="font-semibold text-[#4F5B72]">{rotulo}</span>
      {children}
      {erro ? (
        <span role="alert" className="text-sm font-semibold text-[#8A1C1C]">
          {erro}
        </span>
      ) : null}
    </label>
  );
}

export function FormularioImovel({ inicial, opcoes, id, titulo, falta, salvo, codigoSalvo }: Props) {
  const [estado, acao, enviando] = useActionState<EstadoImovel | undefined, FormData>(salvarImovelAction, undefined);
  const [aba, setAba] = useState<(typeof ABAS)[number]>("Identificação");
  const erros = estado?.erros ?? {};

  return (
    <form action={acao} noValidate aria-label="Cadastro do imóvel" className="flex flex-col gap-4 rounded-2xl border border-[#E8ECF3] bg-white p-5 shadow-sm sm:p-6">
      {id ? <input type="hidden" name="id" value={id} /> : null}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[22px] font-extrabold leading-tight text-[#002356]">{titulo}</h2>
          <p className="text-[#4F5B72]">{falta}</p>
        </div>
        <button type="submit" disabled={enviando} className="min-h-11 rounded-[10px] bg-[#D4A853] px-5 font-bold text-[#002356] disabled:opacity-60">
          {salvo && !estado ? "Salvo" : "Salvar imóvel"}
        </button>
      </div>

      {codigoSalvo && !estado ? (
        <p role="status" className="rounded-[10px] bg-[#DDF0E7] p-3 font-semibold text-[#17533B]">
          Imóvel {codigoSalvo} salvo com sucesso.
        </p>
      ) : null}

      {estado?.erroGeral ? (
        <p role="alert" className="rounded-[10px] bg-[#FBE9E9] p-3 font-semibold text-[#8A1C1C]">
          {estado.erroGeral}
        </p>
      ) : null}

      {estado?.aviso ? (
        <div role="alert" className="flex flex-col gap-3 rounded-[10px] bg-[#FFF4D6] p-3 text-[#7A5A10]">
          <p className="font-semibold">{estado.aviso}</p>
          <button type="submit" name="confirmarDuplicado" value="1" disabled={enviando} className="min-h-11 self-start rounded-[10px] border border-[#7A5A10] bg-white px-4 font-bold text-[#7A5A10] disabled:opacity-60">
            Salvar mesmo assim
          </button>
        </div>
      ) : null}

      <div role="tablist" className="flex flex-wrap gap-1 border-b border-[#D8DEE9]">
        {ABAS.map((nome) => (
          <button
            key={nome}
            type="button"
            role="tab"
            aria-selected={aba === nome}
            onClick={() => setAba(nome)}
            className={`min-h-11 border-b-[3px] px-4 text-[#0E1B33] ${aba === nome ? "border-[#D4A853] font-bold" : "border-transparent font-medium"}`}
          >
            {nome}
          </button>
        ))}
      </div>

      <section hidden={aba !== "Identificação"} className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Nome de Identificação do Imóvel" erro={erros.nome}>
          <input name="nome" defaultValue={inicial.nome} className={entrada} />
        </Campo>
        <Campo rotulo="Tipo *" erro={erros.tipo}>
          <select name="tipo" defaultValue={inicial.tipo} className={entrada}>
            {TIPOS_DE_IMOVEL.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Finalidade" erro={erros.finalidade}>
          <select name="finalidade" defaultValue={inicial.finalidade || "Locação"} className={entrada}>
            {FINALIDADES.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Situação *" erro={erros.situacao}>
          <select name="situacao" defaultValue={inicial.situacao} className={entrada}>
            {SITUACOES_DO_CADASTRO.map((s) => (
              <option key={s.valor} value={s.valor}>
                {s.rotulo}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="CEP" erro={erros.cep}>
          <input name="cep" inputMode="numeric" defaultValue={inicial.cep} placeholder="29700-000" className={entrada} />
        </Campo>
        <Campo rotulo="Endereço *" erro={erros.endereco}>
          <input name="endereco" defaultValue={inicial.endereco} className={entrada} />
        </Campo>
        <Campo rotulo="Número" erro={erros.numero}>
          <input name="numero" defaultValue={inicial.numero} className={entrada} />
        </Campo>
        <Campo rotulo="Complemento">
          <input name="complemento" defaultValue={inicial.complemento} className={entrada} />
        </Campo>
        <Campo rotulo="Bairro">
          <input name="bairro" defaultValue={inicial.bairro} className={entrada} />
        </Campo>
        <Campo rotulo="Cidade *" erro={erros.cidade}>
          <input name="cidade" defaultValue={inicial.cidade} className={entrada} />
        </Campo>
        <Campo rotulo="UF *" erro={erros.uf}>
          <input name="uf" maxLength={2} defaultValue={inicial.uf} className={`${entrada} uppercase`} />
        </Campo>
        <Campo rotulo="Matrícula" erro={erros.matricula}>
          <input name="matricula" defaultValue={inicial.matricula} className={entrada} />
        </Campo>
        <Campo rotulo="Inscrição do IPTU" erro={erros.inscricaoIptu}>
          <input name="inscricaoIptu" defaultValue={inicial.inscricaoIptu} className={entrada} />
        </Campo>
      </section>

      <section hidden={aba !== "Características"} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Campo rotulo="Quartos" erro={erros.quartos}>
          <input type="number" min={0} name="quartos" defaultValue={inicial.quartos} className={entrada} />
        </Campo>
        <Campo rotulo="Suítes" erro={erros.suites}>
          <input type="number" min={0} name="suites" defaultValue={inicial.suites} className={entrada} />
        </Campo>
        <Campo rotulo="Banheiros" erro={erros.banheiros}>
          <input type="number" min={0} name="banheiros" defaultValue={inicial.banheiros} className={entrada} />
        </Campo>
        <Campo rotulo="Vagas" erro={erros.vagas}>
          <input type="number" min={0} name="vagas" defaultValue={inicial.vagas} className={entrada} />
        </Campo>
        <fieldset className="flex flex-wrap gap-6 sm:col-span-2 lg:col-span-3">
          <legend className="mb-2 font-semibold text-[#4F5B72]">Cômodos</legend>
          {[
            { nome: "temSala", rotulo: "Sala", valor: inicial.temSala },
            { nome: "temCozinha", rotulo: "Cozinha", valor: inicial.temCozinha },
            { nome: "temAreaServico", rotulo: "Área de serviço", valor: inicial.temAreaServico },
          ].map((c) => (
            <label key={c.nome} className="flex items-center gap-2 text-[#0E1B33]">
              <input type="checkbox" name={c.nome} value="sim" defaultChecked={c.valor === "sim"} className="size-5" />
              {c.rotulo}
            </label>
          ))}
        </fieldset>
        <Campo rotulo="Andar" erro={erros.andar}>
          <input name="andar" defaultValue={inicial.andar} className={entrada} />
        </Campo>
        <Campo rotulo="Mobília" erro={erros.mobilia}>
          <select name="mobilia" defaultValue={inicial.mobilia || "Sem mobília"} className={entrada}>
            {MOBILIAS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Aceita pets" erro={erros.pets}>
          <select name="pets" defaultValue={inicial.pets || "Não informado"} className={entrada}>
            {OPCOES_PETS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </Campo>
      </section>

      <section hidden={aba !== "Comodidades"} className="flex flex-col gap-4">
        <div role="group" aria-label="Comodidades" className="flex flex-wrap gap-2">
          {COMODIDADES.map((c) => (
            <label key={c} className="cursor-pointer">
              <input type="checkbox" name="comodidades" value={c} defaultChecked={inicial.comodidades.includes(c)} className="peer sr-only" />
              <span className="inline-flex min-h-11 items-center rounded-full border border-[#D8DEE9] bg-white px-4 font-semibold text-[#002356] peer-checked:border-[#002356] peer-checked:bg-[#002356] peer-checked:text-white peer-focus-visible:outline-3 peer-focus-visible:outline-[#D4A853]">
                {c}
              </span>
            </label>
          ))}
        </div>
        <button type="button" disabled title="Fotos entram em uma etapa futura" className="min-h-[120px] cursor-not-allowed rounded-[14px] border-2 border-dashed border-[#A9B4C6] bg-[#F6F8FC] font-semibold text-[#002356] opacity-70">
          Adicionar fotos do imóvel (em breve)
        </button>
      </section>

      <section hidden={aba !== "Valores e vínculos"} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Campo rotulo="Aluguel (R$)" erro={erros.aluguel}>
          <CampoValor name="aluguel" defaultValue={inicial.aluguel} placeholder="1.200,00" className={entrada} />
        </Campo>
        <Campo rotulo="Valor de venda (R$)" erro={erros.valorVenda}>
          <CampoValor name="valorVenda" defaultValue={inicial.valorVenda} placeholder="0,00" className={entrada} />
        </Campo>
        <Campo rotulo="Condomínio (R$/mês)" erro={erros.condominio}>
          <CampoValor name="condominio" defaultValue={inicial.condominio} placeholder="0,00" className={entrada} />
        </Campo>
        <Campo rotulo="IPTU (R$/ano)" erro={erros.iptu}>
          <CampoValor name="iptu" defaultValue={inicial.iptu} placeholder="0,00" className={entrada} />
        </Campo>
        <Campo rotulo="Locador *" erro={erros.ownerId} className="sm:col-span-2">
          <select name="ownerId" defaultValue={inicial.ownerId} className={entrada}>
            <option value="">Escolha um locador</option>
            {opcoes.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nome}
              </option>
            ))}
          </select>
        </Campo>
        <p className="text-sm text-[#4F5B72] sm:col-span-2">O contrato deste imóvel aparece aqui quando o cadastro de contratos (US-3.5) for feito.</p>
      </section>

      <div className="flex gap-2">
        <Link href={id ? `/imoveis?id=${id}` : "/imoveis"} className="flex min-h-11 items-center rounded-[10px] border border-[#D8DEE9] px-5 font-semibold text-[#002356]">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
