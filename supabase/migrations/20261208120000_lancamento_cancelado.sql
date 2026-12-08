-- Exclusão de lançamento do locador (dez/2026): exclusão lógica, sem apagar a linha.
-- Aditiva: cria uma coluna nova, vazia por padrão. Nada existente é alterado ou apagado.
-- Lançamento com cancelled_at preenchido não aparece na lista nem nos totais.
-- Para desfazer (só se ninguém tiver usado ainda): alter table public.monthly_expense_items drop column cancelled_at;

alter table public.monthly_expense_items
  add column if not exists cancelled_at timestamptz null;
