-- Minutas de contrato por locatário (docs/historias/fatia-minutas.md).
-- Aplicada no Supabase azdqwlvcltbooxbnjetv em 01/12/2026 com autorização do dono do projeto.
-- Aditiva: cria uma tabela nova e um bucket privado. Nada existente é alterado.
-- Uma linha por locatário (só a versão mais recente, decisão de 01/12/2026).
-- Para desfazer (só se não houver minutas gravadas): drop table public.minutas_locatarios;
--   delete from storage.buckets where id = 'contract-drafts';

create table if not exists public.minutas_locatarios (
  id bigserial primary key,
  company_id integer not null default 1,
  tenant_id integer not null references public.tenants(id),
  file_name character varying(255) not null,
  storage_key text not null,
  situacao text not null check (situacao in ('aguardando', 'preenchida')),
  enviado_por integer not null references public.users(id),
  enviado_em timestamp with time zone not null default now(),
  constraint minutas_locatarios_unica unique (company_id, tenant_id)
);

alter table public.minutas_locatarios enable row level security;

insert into storage.buckets (id, name, public)
values ('contract-drafts', 'contract-drafts', false)
on conflict (id) do nothing;
