-- Fechamento do relatório mensal por locador (dez/2026). Aditiva: cria tabela nova; nada existente é alterado ou apagado.
-- Guarda a foto do relatório no momento do fechamento (snapshot). Reabrir só preenche reopened_at; não apaga a linha.
-- Para desfazer (só se ainda não foi usado): drop table public.relatorio_fechamentos;

create table if not exists public.relatorio_fechamentos (
  id integer generated always as identity primary key,
  company_id integer not null default 1 references public.companies(id),
  owner_id integer not null references public.owners(id),
  competence varchar(7) not null,
  closed_at timestamptz not null default now(),
  closed_by integer not null references public.users(id),
  reopened_at timestamptz null,
  reopened_by integer null references public.users(id),
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);

-- Só um fechamento aberto (não reaberto) por locador e competência.
create unique index if not exists relatorio_fechamentos_aberto_unico
  on public.relatorio_fechamentos (company_id, owner_id, competence)
  where reopened_at is null;

-- Mesma regra das outras tabelas: RLS ligado e sem política, então só o servidor (chave de serviço) acessa.
alter table public.relatorio_fechamentos enable row level security;
