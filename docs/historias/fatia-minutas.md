# Minutas de contrato (pedido do dono, 01/12/2026)

Tela `/minutas`, nova aba dentro de **Locação**, logo depois de "Contratos". Visual: o mesmo da tela Locatários (decisão de 01/12/2026).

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
- Dado um usuário operacional, então "Minutas" aparece no menu e /minutas abre, sem precisar de liberação em Usuários e acessos (decisão do dono, 10/12/2026).

Tamanho: M · Depende de: nenhuma.

## US-M.2 Anexar e substituir a minuta (.docx)
**Como** dono **quero** anexar a minuta de um locatário **para** a secretária preencher; **como** secretária **quero** anexar a versão preenchida **para** deixá-la pronta.

- Botão "Anexar minuta" (sem arquivo) ou "Substituir" (com arquivo) na linha do locatário.
- Aceita **só .docx** até 10 MB, conferindo que o arquivo é mesmo um Word (reaproveita `validarDocumento` de `contratos-documentos-regras.ts`, permitindo só `docx`).
- Envio do **admin** → situação "Aguardando preenchimento". Envio do **operacional** → situação "Preenchida".
- Antes de substituir, confirmação: "A minuta atual de <locatário> será substituída e não poderá ser recuperada. Continuar?"
- Arquivo guardado no bucket privado `contract-drafts`, um por locatário; registro em tabela nova `minutas_locatarios` (migration só aditiva `20261201131535_minutas_locatarios.sql`).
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

## Decididos (01/12/2026)
- Não há botão de remover: a secretária baixa, edita e **substitui** pela minuta preenchida.
- Locatário sem contrato ativo continua na lista; filtro "Só com contrato ativo".

## US-M.4 — Várias minutas por locatário (feat/us-minutas-multiplas)
Pedido do dono: um locatário pode ter mais de uma minuta (há casos com mais de 10).
- Cada envio vira uma minuta nova. Nenhuma é substituída. O arquivo fica guardado com caminho próprio no bucket `contract-drafts`.
- A tela mostra, para o locatário escolhido, a lista de todas as minutas: data, quem enviou, situação e botão Baixar.
- A situação na lista principal é a da minuta mais recente.
- **Arquivar** (administrador e operacional): a minuta sai da lista principal e vai para "Arquivadas", sem ser apagada. **Restaurar** (administrador e operacional) devolve para a lista. Decisão do dono, 10/12/2026. Decisão do dono: não há exclusão definitiva, porque as regras do projeto proíbem apagar registros de negócio.
- Migração aditiva `20261202100000_minutas_arquivos.sql`: cria a tabela `minutas_arquivos` e copia as minutas atuais de `minutas_locatarios`. A tabela antiga continua no banco, sem uso.
- Ação de arquivar e restaurar fica registrada na auditoria.

Roteiro de teste:
1. Como admin, abra Minutas, escolha um locatário e anexe uma minuta. Ela aparece na lista com "Aguardando preenchimento".
2. Anexe mais uma minuta para o mesmo locatário. As duas devem aparecer, a mais recente no topo, e a situação do locatário na lista principal deve ser da mais recente.
3. Clique em Arquivar numa delas. Ela some da lista e aparece em "Arquivadas". Clique em Restaurar e ela volta.
4. Entre como usuário operacional (secretária). Ela consegue anexar e baixar, mas não vê os botões Arquivar e Restaurar.
5. Baixe uma minuta e confira se o arquivo abre no Word.

## Atualização (10/12/2026)
- Operacional abre a aba Minutas sem liberação do admin; anexa, baixa, arquiva/restaura e envia ao dono por e-mail.
- "Enviar por e-mail" abre o programa de e-mail com assunto e texto prontos. O anexo é colocado à mão (o navegador não anexa arquivo). Envio automático pelo sistema continua fora da v1.

## US-M.5 Excluir minuta (no lugar de Arquivar)
**Como** dono **quero** excluir uma minuta **para** tirar de vez arquivos errados ou que não servem mais.

Decisões do dono (18/12/2026):
- O botão "Arquivar" vira "Excluir". Só o **administrador** vê e usa (a secretária não exclui, regra do projeto).
- O arquivamento deixa de existir: sem seção "Arquivadas", sem "Restaurar", e "Excluir vínculo" do contrato não arquiva mais as minutas do locatário.
- As 3 minutas que estavam arquivadas são apagadas (com confirmação à parte).

Regras:
- Confirmação com o nome do arquivo e aviso de que não há desfazer.
- Apaga o registro (`minutas_arquivos`) e o arquivo no armazenamento (`contract-drafts`).
- Auditoria `minuta.excluida` com todos os dados do registro apagado.
- Se algo impedir, a mensagem aparece na tela (sem tela de erro genérica).

Critérios:
- Dado administrador, quando exclui uma minuta e confirma, então ela some da lista e o download dela deixa de funcionar.
- Dado operacional, então o botão "Excluir" não aparece e o servidor recusa a exclusão.
- Dado locatário com uma única minuta excluída, então a situação dele volta para "Sem minuta".

Tamanho: P · Depende de: US-M.4
