-- Exclusão de locatário em cascata numa transação só (16/12/2026, aprovado pelo dono do projeto).
-- Antes o servidor apagava tabela por tabela: se parasse no meio, parte dos dados sumia (houve 4 falhas em 15/12/2026).
-- Agora tudo acontece aqui dentro: ou apaga tudo e grava a auditoria, ou não apaga nada.
-- Mesmas regras de antes (CLAUDE.md): bloqueia se houver cobrança paga ou mês fechado; grava os dados apagados na auditoria.
-- Também apaga os documentos dos contratos do locatário (o arquivo continua no Storage; o caminho fica na auditoria).
-- Aditiva: só cria a função. Para desfazer: drop function public.excluir_locatario_cascata(integer, integer);

create or replace function public.excluir_locatario_cascata(p_tenant_id integer, p_usuario_id integer)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_locatario jsonb;
  v_contratos integer[];
  v_cobrancas integer[];
  v_dividas integer[];
  v_descontos integer[];
  v_lancamentos integer[];
  v_dados jsonb;
begin
  -- Trava o locatário até o fim, para duas exclusões ao mesmo tempo não se cruzarem.
  select to_jsonb(t) into v_locatario from public.tenants t where t.company_id = 1 and t.id = p_tenant_id for update;
  if v_locatario is null then
    return jsonb_build_object('erro', 'Registro não encontrado.');
  end if;

  if exists (select 1 from public.monthly_entries m where m.company_id = 1 and m.tenant_id = p_tenant_id and m.paid_cents > 0) then
    return jsonb_build_object('erro', 'Este locatário tem cobrança com valor pago. Ela não pode ser excluída.');
  end if;
  if exists (
    select 1 from public.monthly_entries m
      join public.relatorio_fechamentos f
        on f.company_id = 1 and f.owner_id = m.owner_id and f.competence = m.competence and f.reopened_at is null
     where m.company_id = 1 and m.tenant_id = p_tenant_id
  ) then
    return jsonb_build_object('erro', 'Há cobrança deste locatário em mês fechado. Ela não pode ser excluída.');
  end if;

  select coalesce(array_agg(id), '{}') into v_contratos from public.contracts where company_id = 1 and tenant_id = p_tenant_id;
  select coalesce(array_agg(id), '{}') into v_cobrancas from public.monthly_entries where company_id = 1 and tenant_id = p_tenant_id;
  select coalesce(array_agg(id), '{}') into v_dividas from public.tenant_debts where company_id = 1 and tenant_id = p_tenant_id;
  select coalesce(array_agg(id), '{}') into v_descontos from public.descontos_acrescimos
   where company_id = 1 and (locatario_id = p_tenant_id or contrato_id = any(v_contratos));
  select coalesce(array_agg(id), '{}') into v_lancamentos from public.financial_ledger_entries
   where company_id = 1 and (monthly_entry_id = any(v_cobrancas) or contract_id = any(v_contratos));

  -- Foto de tudo que vai sair, no mesmo formato que o servidor gravava ({"dados": {tabela: [linhas]}}).
  v_dados := jsonb_build_object(
    'tenants', jsonb_build_array(v_locatario),
    'contracts', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.contracts x where x.id = any(v_contratos)),
    'contract_documents', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.contract_documents x where x.contract_id = any(v_contratos)),
    'monthly_entries', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.monthly_entries x where x.id = any(v_cobrancas)),
    'financial_ledger_entries', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.financial_ledger_entries x where x.id = any(v_lancamentos)),
    'pendency_receipts', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.pendency_receipts x where x.company_id = 1 and x.monthly_entry_id = any(v_cobrancas)),
    'descontos_acrescimos_aplicacoes', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.descontos_acrescimos_aplicacoes x where x.monthly_entry_id = any(v_cobrancas)),
    'contract_rent_changes', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.contract_rent_changes x where x.company_id = 1 and x.contract_id = any(v_contratos)),
    'descontos_acrescimos', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.descontos_acrescimos x where x.id = any(v_descontos)),
    'tenant_debts', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.tenant_debts x where x.id = any(v_dividas)),
    'tenant_debt_payments', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.tenant_debt_payments x where x.company_id = 1 and x.debt_id = any(v_dividas)),
    'tenant_owners', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.tenant_owners x where x.company_id = 1 and x.tenant_id = p_tenant_id),
    'minutas_arquivos', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.minutas_arquivos x where x.company_id = 1 and x.tenant_id = p_tenant_id),
    'minutas_locatarios', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.minutas_locatarios x where x.company_id = 1 and x.tenant_id = p_tenant_id)
  );

  -- Ordem: primeiro o que aponta para outros, depois o próprio locatário.
  delete from public.financial_ledger_entries where id = any(v_lancamentos);
  delete from public.pendency_receipts where company_id = 1 and monthly_entry_id = any(v_cobrancas);
  delete from public.descontos_acrescimos_aplicacoes where monthly_entry_id = any(v_cobrancas);
  delete from public.monthly_entries where id = any(v_cobrancas);
  delete from public.contract_rent_changes where company_id = 1 and contract_id = any(v_contratos);
  delete from public.descontos_acrescimos where id = any(v_descontos);
  delete from public.tenant_debt_payments where company_id = 1 and debt_id = any(v_dividas);
  delete from public.tenant_debts where id = any(v_dividas);
  delete from public.tenant_owners where company_id = 1 and tenant_id = p_tenant_id;
  delete from public.minutas_arquivos where company_id = 1 and tenant_id = p_tenant_id;
  delete from public.minutas_locatarios where company_id = 1 and tenant_id = p_tenant_id;
  delete from public.contract_documents where contract_id = any(v_contratos);
  delete from public.contracts where id = any(v_contratos);
  delete from public.tenants where company_id = 1 and id = p_tenant_id;

  insert into public.audit_events (company_id, user_id, entity, entity_id, action, metadata)
  values (1, p_usuario_id, 'tenants', p_tenant_id, 'record.deleted', jsonb_build_object('dados', v_dados)::text);

  return jsonb_build_object('ok', true);
end;
$$;

-- Só o servidor (chave de serviço) chama. A chave pública do navegador não pode executar.
revoke all on function public.excluir_locatario_cascata(integer, integer) from public, anon, authenticated;
grant execute on function public.excluir_locatario_cascata(integer, integer) to service_role;
