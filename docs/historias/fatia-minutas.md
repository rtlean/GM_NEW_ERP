# Minutas de contrato (pedido do dono, 01/12/2026)

Tela `/minutas`, nova aba dentro de **Locação**, logo depois de "Contratos".
Design: ainda não existe no Claude Design. ⚠️ Desenhar `Minutas.dc.html` antes do código (regra do projeto) ou aprovar seguir o padrão visual da tela Locatários.

Decisões do dono do projeto (01/12/2026):
- A minuta é um arquivo **Word (.docx)**, ligada ao **locatário** (não ao contrato): serve também para quem ainda não tem contrato no sistema.
- O preenchimento é feito **fora do ERP**: a secretária baixa, preenche no Word e anexa de volta.
- Guarda **só a versão mais recente**: cada envio substitui o anterior.
- O envio ao dono (WhatsApp ou e-mail) é **externo**. O ERP não envia nada.

Fluxo:
1. Dono (admin) anexa a minuta em branco ao locatário → status **Aguardando preenchimento**.
2. Secretária (operacional) baixa, preenche no Word e anexa a versão preenchida → status **Preenchida**.
3. Secretária baixa a minuta preenchida e envia ao dono por fora do sistema.

## US-M.1 Lista de locatários com a minuta ao lado
**Como** dono ou secretária **quero** ver todos os locatários com a situação da minuta **para** saber o que falta fazer.

- Tabela: locatário (nome e código do imóvel), CPF/CNPJ mascarado, situação da minuta, data e autor do último envio, ações.
- Situação: **Sem minuta** (cinza), **Aguardando preenchimento** (amarelo), **Preenchida** (verde).
- Busca por nome ou CPF/CNPJ; filtro por situação.
- Resumo no topo: quantos sem minuta, aguardando e preenchidas.

Critérios:
- Dado um locatário sem arquivo, então a linha mostra "Sem minuta" e o botão "Anexar minuta".
- Dado o filtro "Aguardando preenchimento", então só aparecem os locatários com essa situação.
- Dado um usuário operacional sem a tela "Minutas" liberada em Usuários e acessos, então "Minutas" não aparece no menu e /minutas responde "Sem permissão".

Tamanho: M · Depende de: nenhuma.

## US-M.2 Anexar e substituir a minuta (.docx)
**Como** dono **quero** anexar a minuta de um locatário **para** a secretária preencher; **como** secretária **quero** anexar a versão preenchida **para** deixá-la pronta.

- Botão "Anexar minuta" (sem arquivo) ou "Substituir" (com arquivo) na linha do locatário.
- Aceita **só .docx** até 10 MB, conferindo que o arquivo é mesmo um Word (reaproveita `validarDocumento` de `contratos-documentos-regras.ts`, permitindo só `docx`).
- Envio do **admin** → situação "Aguardando preenchimento". Envio do **operacional** → situação "Preenchida".
- Antes de substituir, confirmação: "A minuta atual de <locatário> será substituída e não poderá ser recuperada. Continuar?"
- Arquivo guardado no bucket privado `contract-drafts`, um por locatário; registro em tabela nova `tenant_contract_drafts` (migration **só aditiva**: tenant_id único, file_name, storage_key, status, updated_by, updated_at, company_id).
- Auditoria: `minuta.anexada` com locatário, situação e usuário.

Critérios:
- Dado um arquivo .pdf ou .doc, então não salva e mostra "Envie um arquivo Word (.docx)."
- Dado um .docx de 11 MB, então não salva e mostra "O arquivo passa de 10 MB."
- Dado que o dono anexa, então a situação vira "Aguardando preenchimento" com data e nome dele.
- Dado que a secretária anexa a versão preenchida, então a situação vira "Preenchida" e o arquivo anterior deixa de existir.
- Dado que o dono substitui uma minuta "Preenchida", então a situação volta para "Aguardando preenchimento".

Tamanho: M · Depende de: US-M.1.

## US-M.3 Baixar a minuta
**Como** secretária **quero** baixar a minuta **para** preenchê-la no Word ou enviá-la ao dono.

- Botão "Baixar" na linha, para admin e operacional com a tela liberada.
- Download pelo servidor, só com sessão válida; nome do arquivo: `Minuta_<locatario>_<AAAA-MM-DD>.docx`.
- O arquivo baixado é idêntico ao enviado (mesma formatação).

Critérios:
- Dado um locatário com minuta, quando clico "Baixar", então recebo o .docx com o nome no formato acima.
- Dado alguém sem login, quando tenta abrir o endereço de download, então recebe "não autorizado" e nenhum arquivo.

Tamanho: P · Depende de: US-M.2.

## Fora desta entrega
- Editar o Word dentro do ERP; preenchimento automático com dados do cadastro; envio por WhatsApp/e-mail; histórico de versões.

## Perguntas em aberto
- O operacional pode **remover** uma minuta, ou só substituir? (Proposta: só substituir; nada é apagado.)
- O locatário encerrado (sem contrato ativo) continua aparecendo na lista? (Proposta: sim, com filtro "Só com contrato ativo".)
