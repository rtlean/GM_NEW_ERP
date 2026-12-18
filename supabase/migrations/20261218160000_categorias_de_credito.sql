-- US-4.11 Crédito do locador: categorias de crédito (decisão do dono, 18/12/2026).
-- Só dados, sem mudança de estrutura. tipo = 'credito' separa das categorias de despesa (tipo 'other').
-- Pode rodar de novo sem duplicar. Rodar só com aprovação do dono do projeto.
insert into public.controles_conta (company_id, nome, tipo, tipo_categoria, ativo, ordem_resumo)
select 1, v.nome, 'credito', 'credito', true, v.ordem
from (values ('Reembolso', 101), ('Devolução de caução', 102), ('Ajuste de repasse', 103), ('Outros créditos', 104)) as v(nome, ordem)
where not exists (select 1 from public.controles_conta c where c.company_id = 1 and c.nome = v.nome);
