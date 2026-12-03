-- Cadastro de imóvel: marcações de Sala, Cozinha e Área de serviço (US cadastro flexível, dez/2026).
-- Aditiva: cria três colunas novas com padrão "não" (false). Nada existente é alterado ou apagado.
-- As colunas de área útil e área total continuam no banco, só deixam de aparecer no formulário.
-- Para desfazer (só se ninguém tiver usado ainda): alter table public.properties drop column has_sala, drop column has_cozinha, drop column has_area_servico;

alter table public.properties
  add column if not exists has_sala boolean not null default false,
  add column if not exists has_cozinha boolean not null default false,
  add column if not exists has_area_servico boolean not null default false;
