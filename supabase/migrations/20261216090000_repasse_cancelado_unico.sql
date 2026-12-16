-- Repasse: cancelamento sem apagar e um repasse ativo por locador e competência (16/12/2026, aprovado pelo dono do projeto).
-- Aditiva: só cria colunas e índice. Repasse liberado nunca é apagado: o registro em dobro fica marcado como cancelado.
-- Para desfazer: drop index public.owner_repasses_ativo_unico; alter table public.owner_repasses drop column cancel_reason, drop column cancelled_by, drop column cancelled_at;

alter table public.owner_repasses
  add column if not exists cancelled_at timestamptz null,
  add column if not exists cancelled_by integer null references public.users(id),
  add column if not exists cancel_reason text null;

-- Regulariza o repasse gravado em dobro em 14/12/2026 (locador 19, competência 2026-12, ids 8 e 9, mesmo valor).
-- Mantém o primeiro (id 8) e cancela o segundo. Em banco sem essa linha (ex.: branch de teste), não faz nada.
do $$
begin
  update public.owner_repasses
     set cancelled_at = now(),
         cancelled_by = 1,
         cancel_reason = 'Registro em dobro do repasse id 8 (dois cliques em 14/12/2026). Cancelado na regularização de 16/12/2026.'
   where id = 9 and company_id = 1 and owner_id = 19 and competence = '2026-12' and cancelled_at is null
     and exists (select 1 from public.owner_repasses o where o.id = 8 and o.owner_id = 19 and o.competence = '2026-12');
  if found then
    insert into public.audit_events (company_id, user_id, entity, entity_id, action, metadata)
    values (1, 1, 'owner', 19, 'repass.cancelled',
            '{"repasseId":9,"mantido":8,"competencia":"2026-12","motivo":"registro em dobro"}');
  end if;
end $$;

-- Um repasse ativo (não cancelado) por locador e competência: o banco recusa o segundo clique.
create unique index if not exists owner_repasses_ativo_unico
  on public.owner_repasses (company_id, owner_id, competence)
  where cancelled_at is null;
