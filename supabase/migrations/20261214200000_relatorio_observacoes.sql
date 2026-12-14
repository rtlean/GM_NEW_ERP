-- Observações manuais do relatório mensal por locador (dez/2026). Aditiva: cria tabela nova; nada existente é alterado.
-- Uma observação por locador e competência. Para desfazer (só se ainda não foi usado): drop table public.relatorio_observacoes;

create table if not exists public.relatorio_observacoes (
  id integer generated always as identity primary key,
  company_id integer not null default 1 references public.companies(id),
  owner_id integer not null references public.owners(id),
  competence varchar(7) not null,
  texto text not null default '',
  updated_at timestamptz not null default now(),
  updated_by integer null references public.users(id)
);

-- Uma linha por locador e competência; o salvamento troca o texto (upsert).
create unique index if not exists relatorio_observacoes_unica
  on public.relatorio_observacoes (company_id, owner_id, competence);

-- Mesma regra das outras tabelas: RLS ligado e sem política, então só o servidor (chave de serviço) acessa.
alter table public.relatorio_observacoes enable row level security;
