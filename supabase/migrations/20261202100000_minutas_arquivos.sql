-- Minutas de contrato com várias versões por locatário (docs/historias/fatia-minutas.md, US-M.4).
-- Aditiva: cria uma tabela nova e copia os registros atuais de minutas_locatarios.
-- Nada existente é alterado ou apagado. A tabela minutas_locatarios continua no banco, sem uso.
-- Arquivar não apaga: só marca arquivada = true (regra do projeto: não apagar registros de negócio).
-- Para desfazer (só se ninguém tiver usado a aba ainda): drop table public.minutas_arquivos;

create table if not exists public.minutas_arquivos (
  id bigserial primary key,
  company_id integer not null default 1,
  tenant_id integer not null references public.tenants(id),
  file_name character varying(255) not null,
  storage_key text not null unique,
  situacao text not null check (situacao in ('aguardando', 'preenchida')),
  enviado_por integer not null references public.users(id),
  enviado_em timestamp with time zone not null default now(),
  arquivada boolean not null default false,
  arquivada_em timestamp with time zone,
  arquivada_por integer references public.users(id)
);

create index if not exists minutas_arquivos_locatario_idx on public.minutas_arquivos (company_id, tenant_id, enviado_em desc);

alter table public.minutas_arquivos enable row level security;

-- Copia a minuta atual de cada locatário (o arquivo no bucket continua no mesmo caminho).
insert into public.minutas_arquivos (company_id, tenant_id, file_name, storage_key, situacao, enviado_por, enviado_em)
select company_id, tenant_id, file_name, storage_key, situacao, enviado_por, enviado_em
from public.minutas_locatarios
on conflict (storage_key) do nothing;
