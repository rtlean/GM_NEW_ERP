# Esquema do Backend — banco existente

## 1. Decisão (18/11/2026)
O ERP usa o **mesmo banco e as mesmas tabelas** do sistema antigo: Supabase `azdqwlvcltbooxbnjetv` (https://azdqwlvcltbooxbnjetv.supabase.co).
O sistema antigo **continua em uso** sobre essas tabelas. Consequências:

- O app (Next.js, no servidor) **lê e grava nas tabelas existentes** com `@supabase/supabase-js`. Não cria esquema novo.
- Mudanças de banco são **só aditivas** (nova coluna anulável, nova tabela, novo índice) via migration SQL versionada em `supabase/migrations/`, testada antes em branch do Supabase. **Nunca** renomear, apagar ou mudar tipo de coluna existente enquanto o sistema antigo estiver ativo.
- Tipos TypeScript gerados do banco em `src/lib/database.types.ts` (Supabase CLI `gen types`).
- Toda consulta filtra `company_id = 1` (o banco é multiempresa, mas só existe 1 empresa).
- As tabelas `Locadores`/`Locatários` do projeto CRM_GM_IMOBILI-RIA deixam de ser usadas.

## 2. Tabelas usadas na v1
| Módulo | Tabela | Colunas principais | Linhas (18/11) |
|---|---|---|---|
| auth/usuarios | `users` + `company_users` | name, email, password_hash, role (`user`/`admin`), status (`active`/`inactive`), must_change_password | 5 / 3 |
| locadores | `owners` | full_name, document, email, city, state (UF, US-5.3), phone, admin_fee_percent_basis_points, dados bancários e Pix | 22 |
| locatarios | `tenants` | full_name, cpf, document (CPF/CNPJ limpo, único por empresa), email, phone, owner_id (legado; o vínculo real está em tenant_owners), rent_cents e property_type (não editados pela tela) | 88 |
| vínculo locatário–locador | `tenant_owners` | tenant_id, owner_id, company_id (único por trio); um locatário pode ter vários locadores. A tela de locatários não grava mais este vínculo (ele nasce no contrato, US-3.5) | 88 |
| imoveis | `properties` | code, type, address, city, state, zip_code, rent_cents, occupancy_status, owner_id | 90 |
| contratos | `contracts` | property_id, tenant_id, start_date, end_date, rent_cents, status (`active`/`ended`/`draft`), admin_fee_percent_basis_points | 90 |
| contratos | `contract_rent_changes` | contract_id, rent_cents, previous_rent_cents, effective_date | 2 |
| contratos | `contract_documents` | contract_id, file_name, storage_key, storage_url | 7 |
| mês | `monthly_entries` | contract_id, competence (`AAAA-MM`), due_date, payment_date, status, rent_cents, paid_cents, pending_cents, encargos | 223 |
| lançamentos | `monthly_expense_items` | competence, owner_id, property_id, description, amount_cents, charged_to, cancelled_at (exclusão lógica) | 95 |

Cobranças do mês (US-4.1, sem migração): `monthly_entries` recebe uma linha por contrato ativo e competência (`status` `open`, `rent_cents`, `pending_cents`, `due_date` dia 10). Já existem linhas de 2026-09 a 2026-11 do sistema antigo; a geração não as altera. Trava única por contrato + competência já existe (`monthly_entries_contract_competence_uq`); a geração ignora duplicata sem erro.

Crédito do locador (US-4.11): lançamento em `monthly_expense_items` com valor negativo e `charged_to = owner`, categoria de `controles_conta` com `tipo = 'credito'` (Reembolso, Devolução de caução, Ajuste de repasse, Outros créditos; migração só de dados `20261218160000`). No relatório sai das despesas e entra em "Créditos da competência", somando ao total arrecadado.

Taxa por imóvel (US-4.10): `contracts.admin_fee_percent_basis_points` vazio = segue a taxa do locador (`owners`); preenchido = taxa própria do imóvel, 0 = não cobra. O relatório e o repasse calculam a taxa linha a linha com ela. Migração só de dados `20261218150000` (aprovação à parte).

Repasse manual (US-4.8): grava em `owner_repasses` com `admin_fee_cents` (migração aditiva `20261120160000`). Base do repasse é o total arrecadado no mês (aluguel pago + pintura + água, luz, limpeza + multas, mesma conta do PDF, função `resumoRelatorio`); a taxa incide só sobre o aluguel pago. Despesas de `monthly_expense_items` com `charged_to = owner`. Os 51 repasses antigos de out/nov 2026 não são alterados.
Repasse nunca é apagado: corrige-se com `cancelled_at`, `cancelled_by` e `cancel_reason` (migração `20261216090000`). O índice único parcial `owner_repasses_ativo_unico` (empresa + locador + competência, só não cancelados) impede repasse em dobro; o servidor traduz o erro `23505` em "Este locador já tem repasse nesta competência". Consultas de repasse sempre filtram `cancelled_at is null`. O registro em dobro de 14/12/2026 (id 9, locador 19) está cancelado; vale o id 8.

Aditivo de reajuste em PDF (US-4.7, sem migração): gera PDF com `pdf-lib` e grava em `contract_documents` como nova versão (`file_name` "Aditivo reajuste AAAA-MM-DD.pdf"). Lê o reajuste de `contract_rent_changes`. Auditoria `contract.addendum_generated`.

Reajuste pelo índice (US-4.6, sem migração): grava em `contract_rent_changes` com observação `Reajuste <índice> <percentual>%`. Usa `contracts.adjustment_index` e o dia do início do contrato.

Lançamentos do locador (US-4.4, sem migração): categoria em `control_account_id` (contas de `controles_conta` ativas), data em `expense_date`, observação em `notes`, quem lançou em `created_by`. `charged_to` aceita `owner` ou `tenant` (o banco não tem "imobiliária"). Exclusão lógica (dez/2026, migração aditiva `20261208120000_lancamento_cancelado`): administrador e operacional excluem; a linha recebe `cancelled_at` e some da lista e dos totais. Nada é apagado do banco. Corrigir pode ser por edição ou exclusão.

Crédito (dez/2026, sem migração): o formulário tem "Tipo: Despesa ou Crédito". Crédito é gravado com `amount_cents` negativo.
- Crédito do locador (`charged_to = owner`): reduz "Despesas cobradas do locador" na tela de Lançamentos e a despesa do repasse, então o repasse do mês escolhido sobe.
- Débito e crédito do locatário (`charged_to = tenant`) exigem `property_id`. Entram na cobrança do locatário do mesmo imóvel e mês: `charges_cents` = débitos − créditos aplicados; `pending_cents` = aluguel + `charges_cents` − pago (sem negativo). O crédito abate primeiro a cobrança do mês escolhido.
- Crédito maior que a cobrança: a diferença vira lançamento automático no mês seguinte (`charged_to = tenant`, categoria "Outras", descrição "Saldo a favor de MM/AAAA (crédito excedente)", observação "Gerado automaticamente..."). Se o mês seguinte já tem cobrança, ela é recalculada.
- Ao lançar, editar ou excluir um lançamento do locatário, a cobrança do mês é recalculada na hora, se já existir. Cobrança paga ou cancelada não é mexida.
- Auditoria: `expense.credit_created`, `expense.balance_created`.

Exclusão de vínculo locatário × imóvel (dez/2026, sem migração): o contrato vira `ended` com data de fim de hoje; cobranças `open`/`overdue` viram `cancelled`; cobranças pagas ficam (exige confirmação de que o histórico pode sair das telas); minutas do locatário são arquivadas só se ele não tiver outro contrato ativo. Evento de auditoria `contract.vinculo_excluido`. Nada é apagado. Na tela de Locatários, o botão "Excluir locatário" aplica isso a todos os contratos ativos dele (confere cobrança paga antes de mexer em qualquer um).
| relatórios | `generated_reports`, `report_notes`, `report_exclusions`, `competence_closures` | — | 234 / 6 / 1 / 4 |
| auditoria | `audit_events` | — | 2770 |

Usada na v1 (só leitura pelo sistema, categorias de despesa): `controles_conta`, com as 8 categorias ativas (Água, Energia, Limpeza, Seguro de Incêndio, Seguro Fiança, Manutenção, Pintura, Outras).

Tabelas fora da v1 (não mexer): `financial_ledger_entries`, `expense_allocations`, `owner_repass_methods`, `descontos_acrescimos*`, `tenant_debts*`, `pendency_receipts`, `dashboard_action_items`, `contract_document_analyses`, `contract_divergences`, `brand_settings`, `company_settings*`, `contratos` (vazia, legado).

## 3. Pontos de atenção
| # | Ponto | Tratamento |
|---|---|---|
| 1 | Senhas em `users.password_hash` não estão em BCrypt (formato do app antigo, não identificado) | **Aprovado pelo dono.** Na Fatia 2: login pelo **Supabase Auth**; cada usuário define nova senha no 1º acesso. O perfil (admin/user) continua vindo de `users.role` pelo e-mail. Senhas antigas não são reaproveitadas |
| 2 | Competência é texto `AAAA-MM`, não data | Manter o formato; conversão no TypeScript |
| 3 | `tenants` também guarda `owner_id`/`rent_cents` (duplicado de `contracts`) | Fonte oficial do aluguel = `contracts` + `contract_rent_changes`; não gravar mais em `tenants.rent_cents` sem decisão |
| 4 | Sistema antigo aplica regra proporcional (RN01) em mudança de aluguel | **Decidido:** vale o mês inteiro. Alterar aluguel só pelo ERP novo; histórico antigo fica como foi cobrado |
| 5 | Sistema antigo **parado** por decisão do dono (18/11/2026) | ERP novo é o único que grava; mesmo assim, toda mudança de esquema é testada antes em **branch** do Supabase. Movimentações feitas fora do sistema nesse intervalo serão lançadas no ERP |
| 6 | `contracts.start_date` é `timestamptz` | Ler como data local (America/Sao_Paulo) |
| 7 | Arquivos do contrato (PDF ou Word) em `contract_documents.storage_key`, bucket privado `contract-documents` | Ler e gravar só pelo servidor; o navegador recebe os bytes pela rota `/api/contratos/{id}/arquivo` |

## 4. Aluguel vigente (regra do mês inteiro)
Aluguel da competência M = `rent_cents` da última `contract_rent_changes` com `effective_date` ≤ 1º dia de M; se não houver, `contracts.rent_cents`. Implementado em `src/lib/aluguel.ts` (`aluguelVigente`) com teste.

## Migração 2026-11-19 (US-3.3, tenants_multi_owner) — aditiva
- `owners.city` (nova): cidade do locador.
- `tenants.document` (nova): CPF/CNPJ só dígitos, preenchida a partir de `cpf`. Índice único parcial por (company_id, document).
- `tenant_owners` (nova): vínculo locatário–locador. Preenchida com o `tenants.owner_id` atual (88 vínculos). RLS ligada, sem políticas (acesso só pelo servidor).
- `tenants.owner_id` e `tenants.cpf` continuam existindo, só não são mais a fonte do vínculo nem do documento.
- Testada numa transação com ROLLBACK antes de aplicar.

## Migração 2026-11-19 (US-3.4, properties_detalhes_endereco) — aditiva
- `properties.numero`, `complemento`, `bairro`, `caracteristicas` (novas, texto, opcionais). Os 90 imóveis continuam os mesmos; as colunas ficam vazias até o cadastro preencher.
- `properties.address` continua guardando o endereço (logradouro).
- Testada numa transação com ROLLBACK antes de aplicar.

## Migração 2026-11-20: detalhes do imóvel (design)

Arquivo: `supabase/migrations/20261120090000_properties_detalhes_design_imoveis.sql`. Aditiva, aplicada em produção com aprovação do dono.

- `occupancy_status`: novo valor `sold` (Vendido).
- `properties`: `name`, `finality`, `matricula`, `iptu_registration`, `bedrooms`, `suites`, `bathrooms`, `parking_spots`, `useful_area_m2`, `total_area_m2` (não usadas pelo formulário desde dez/2026), `has_sala`, `has_cozinha`, `has_area_servico` (boolean, padrão false; migração `20261203120000_imovel_comodos.sql`), `floor`, `furnishing`, `pets_allowed`, `sale_value_cents`, `condominium_cents`, `iptu_cents`, `amenities` (text[]).
- Valores monetários em centavos (inteiro). Áreas em m² (numeric 10,2).

## Migração: nenhuma (US-3.6, anexo do contrato)
- Usa `contract_documents` como está: `contract_id`, `file_name`, `mime_type` (PDF ou Word), `storage_key`, `version` (1, 2, 3...), `created_by`, `updated_by`.
- Cada envio é uma linha nova. A versão atual é a de maior `version` do contrato. Nada é apagado.
- Eventos de auditoria: `entity = contract`, `action = contract.document_uploaded` ou `contract.document_replaced`, `metadata` em JSON texto (`versao`, `versaoAnterior`, `arquivo`, `tipo`).
- Os 7 registros antigos têm `contract_id` vazio e não aparecem em nenhum contrato.

## Migração: nenhuma (US-3.7, alterar aluguel)
- Usa `contract_rent_changes` como está. Aluguel do mês = última alteração com `effective_date` até o dia 1 do mês; sem alteração, `contracts.rent_cents`.
- Auditoria: `entity = contract`, `action = contract.rent_changed`, `metadata` JSON texto (`competencia`, `anteriorCentavos`, `novoCentavos`, `observacao`).
- Lista de contratos, Dashboard e locatários leem o aluguel do mês atual em lote (`aluguelNoMesPorContrato`).

## Migração 2026-11-21 (US-5.3, relatorio_conferencia_e_uf_locador) — aditiva
- `owners.state` (varchar 2, vazio nos cadastros atuais): UF do locador, mostrada no cabeçalho do relatório como "Cidade / UF".
- Tabela nova `relatorio_conferencias`: company_id, owner_id (locador), competence (AAAA-MM, único por empresa + locador + competência), conferido (boolean), conferido_por (usuário), conferido_em. RLS ligado; o servidor acessa com a chave de serviço.
- Desmarcar a conferência muda `conferido` para falso; a linha não é apagada. Cada alteração grava um evento em `audit_events` (relatorio.conferido / relatorio.desconferido).
- Para desfazer (só se nenhum dado novo tiver sido gravado): `drop table public.relatorio_conferencias;` e `alter table public.owners drop column state;`.


### Minutas com várias versões — 2026-12-02 (US-M.4)
- Migração aditiva `20261202100000_minutas_arquivos.sql`: nova tabela `minutas_arquivos` (várias minutas por locatário, com arquivamento sem apagar) e cópia dos registros de `minutas_locatarios`.
- `minutas_locatarios` permanece no banco, sem uso pelo sistema.
- Para desfazer (só se ninguém tiver usado a aba): `drop table public.minutas_arquivos;`.

## Fechamento do relatório (dez/2026)

Tabela nova `relatorio_fechamentos` (migração aditiva `supabase/migrations/20261212120000_relatorio_fechamento.sql`). Ainda não aplicada em produção: só depois de aprovação do dono.

- Uma linha por fechamento: `owner_id`, `competence` (`AAAA-MM`), `closed_at`/`closed_by`, `reopened_at`/`reopened_by`, `snapshot` (foto do relatório no momento do fechamento).
- Índice único parcial: só um fechamento aberto (sem `reopened_at`) por locador e mês.
- Reabrir não apaga: marca `reopened_at`. Histórico fica na tabela.
- Fechar: qualquer usuário com a tela Relatório. Reabrir: só `admin`.
- Com o mês fechado, o locador fica travado: não grava nem exclui lançamento, não gera cobrança nova e não recalcula cobrança. O relatório mostra a foto gravada; a conferência continua ao vivo.
- Auditoria: `report.closed` e `report.reopened` em `audit_events`.

## Cobranças por locador: lançamento manual (dez/2026, sem migração)

- Tela Cobranças: uma lista por locador, com os locatários dos contratos ativos dele. Cada locatário tem "Gerar cobrança" (só se não existir no mês) e "Editar vencimento, pagamento e status".
- Edição grava em `monthly_entries`: `due_date` (vencimento, livre, qualquer dia), `paid_cents` (valor pago), `payment_date` (data do pagamento), `status` e `pending_cents`.
- Total da cobrança = `rent_cents` + `charges_cents`. Pendência = total − pago, nunca negativa.
- Marcar "Pago" preenche o valor com o total; se for reduzido, o status vira "Parcial" sozinho. "Atrasado" é manual. "Em aberto" não tem valor pago nem data de pagamento: ao escolher, valor e data são zerados e não há erro.
- Valor pago exige data de pagamento. Sem valor pago, não pode haver data.
- Mês fechado para o locador (fechamento de competência): não altera nem gera cobrança.
- Quem pode: administrador e operacional (tela `cobranca`).
- Auditoria: `charge.updated` em `audit_events`.
- Relatório mensal lê vencimento, status e data de pagamento desta tabela.

## Observações do relatório mensal (dez/2026)

Migração aditiva `20261214200000_relatorio_observacoes.sql`: cria `relatorio_observacoes` (uma linha por locador e competência, com `texto`, `updated_at` e `updated_by`). Índice único em `(company_id, owner_id, competence)`. RLS ligado, sem política (só o servidor acessa).

- Salvar troca o texto (upsert) e grava auditoria `report.notes_saved` (sem o texto, só a quantidade de caracteres).
- Mês fechado recusa a alteração (`exigirRelatorioAberto`). O texto entra na foto do fechamento, então o relatório fechado sai com o texto que existia ao fechar.
- Limite de 2.000 caracteres; vazio apaga a observação.
- Aparece no PDF no bloco OBSERVAÇÕES, na página do Resumo Final, lado direito.

## Exclusão definitiva (decisão do dono, 15/12/2026)

- Botão "Excluir" em locadores, locatários, imóveis, contratos e cobranças. Só administrador (a ação recusa usuário operacional).
- Pede confirmação e avisa que não há desfazer.
- Só exclui se nenhum registro ligado existir (lista em `src/lib/exclusao-regras.ts`). Se existir, mostra o que impede e não apaga.
- Bloqueado: cobrança com valor pago, mês fechado, repasse liberado.
- Grava `audit_events` (`action = record.deleted`) com os dados apagados.
- Exclusão de **locatário** é em cascata: apaga contratos, cobranças, lançamentos do razão, descontos/acréscimos, dívidas e minutas dele. Bloqueada se houver cobrança paga ou mês fechado. Roda numa transação só, na função `public.excluir_locatario_cascata(p_tenant_id, p_usuario_id)` (migração `20261216091000`): ou apaga tudo (inclusive `contract_documents` dos contratos dele) e grava `record.deleted` com os dados, ou não apaga nada. Só a chave de serviço executa a função.
- Lançamentos (`monthly_expense_items`) são excluídos de vez, só admin. Bloqueados se o mês estiver fechado ou houver repasse liberado no mês. Repasses liberados não têm botão.
