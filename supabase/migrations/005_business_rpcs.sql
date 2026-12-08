-- 1. Conversión transaccional de Prospecto (Cliente rápido) a Cliente definitivo (Doc 03 §3)
create or replace function public.convert_prospect_to_client(
  p_prospect_id uuid,
  p_abbreviation text,
  p_tax_id_cuit text default null,
  p_industry text default null,
  p_quote_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_prospect public.prospects%rowtype;
  v_client_id uuid;
begin
  if not public.is_internal_team() then
    raise exception 'Permission denied: internal team only';
  end if;

  select * into v_prospect
  from public.prospects
  where id = p_prospect_id
  for update;

  if not found then
    raise exception 'Prospect % not found', p_prospect_id;
  end if;

  if v_prospect.converted_client_id is not null then
    v_client_id := v_prospect.converted_client_id;
  else
    insert into public.clients (name, abbreviation, tax_id_cuit, industry, is_active)
    values (
      coalesce(nullif(trim(v_prospect.company_name), ''), v_prospect.contact_name),
      upper(trim(p_abbreviation)),
      nullif(trim(coalesce(p_tax_id_cuit, '')), ''),
      nullif(trim(coalesce(p_industry, '')), ''),
      true
    )
    returning id into v_client_id;

    update public.prospects
    set converted_client_id = v_client_id
    where id = p_prospect_id;
  end if;

  if p_quote_id is not null then
    update public.quotes
    set client_id = v_client_id
    where id = p_quote_id
      and (prospect_id = p_prospect_id or client_id is null);
  else
    update public.quotes
    set client_id = v_client_id
    where prospect_id = p_prospect_id
      and client_id is null;
  end if;

  return v_client_id;
end;
$$;

revoke execute on function public.convert_prospect_to_client(uuid, text, text, text, uuid) from public, anon;
grant execute on function public.convert_prospect_to_client(uuid, text, text, text, uuid) to authenticated;

-- 2. Sugerencia histórica de valor hora por cliente (Doc 03 §3)
create or replace function public.get_client_hourly_rate_suggestions(p_client_id uuid)
returns table (
  hourly_rate numeric(12, 2),
  currency text,
  last_used_at timestamptz
)
language sql
security invoker
stable
set search_path = public
as $$
  select
    p.hourly_rate,
    p.currency,
    max(p.created_at) as last_used_at
  from public.projects p
  where p.client_id = p_client_id
    and p.billing_type = 'hourly'
    and p.hourly_rate is not null
  group by p.hourly_rate, p.currency
  order by max(p.created_at) desc;
$$;

revoke execute on function public.get_client_hourly_rate_suggestions(uuid) from public, anon;
grant execute on function public.get_client_hourly_rate_suggestions(uuid) to authenticated;

-- 3. Rentabilidad real y consumo de horas por proyecto (Doc 03 §3 — Valor fijo vs Valor hora)
create or replace function public.get_project_profitability(p_project_id uuid default null)
returns table (
  project_id uuid,
  project_name text,
  client_id uuid,
  billing_type text,
  currency text,
  hourly_rate numeric(12, 2),
  fixed_amount numeric(12, 2),
  time_limit_hours numeric(8, 2),
  total_hours numeric(10, 2),
  billable_hours numeric(10, 2),
  effective_hourly_rate numeric(12, 2),
  estimated_billable_amount numeric(12, 2),
  limit_usage_pct numeric(6, 2)
)
language sql
security invoker
stable
set search_path = public
as $$
  with durations as (
    select
      te.project_id,
      coalesce(sum(extract(epoch from (coalesce(te.ended_at, now()) - te.started_at)) / 3600.0), 0) as total_h,
      coalesce(sum(case when te.is_billable then extract(epoch from (coalesce(te.ended_at, now()) - te.started_at)) / 3600.0 else 0 end), 0) as billable_h
    from public.time_entries te
    where p_project_id is null or te.project_id = p_project_id
    group by te.project_id
  )
  select
    p.id as project_id,
    p.name as project_name,
    p.client_id,
    p.billing_type,
    p.currency,
    p.hourly_rate,
    p.fixed_amount,
    p.time_limit_hours,
    round(coalesce(d.total_h, 0)::numeric, 2) as total_hours,
    round(coalesce(d.billable_h, 0)::numeric, 2) as billable_hours,
    case
      when p.billing_type = 'fixed' and coalesce(d.total_h, 0) > 0 then round((coalesce(p.fixed_amount, 0) / d.total_h)::numeric, 2)
      when p.billing_type = 'hourly' then p.hourly_rate
      else null
    end as effective_hourly_rate,
    case
      when p.billing_type = 'fixed' then coalesce(p.fixed_amount, 0)
      else round((coalesce(d.billable_h, 0) * coalesce(p.hourly_rate, 0))::numeric, 2)
    end as estimated_billable_amount,
    case
      when p.time_limit_hours is not null and p.time_limit_hours > 0
        then round(((coalesce(d.total_h, 0) / p.time_limit_hours) * 100.0)::numeric, 2)
      else null
    end as limit_usage_pct
  from public.projects p
  left join durations d on d.project_id = p.id
  where p_project_id is null or p.id = p_project_id;
$$;

revoke execute on function public.get_project_profitability(uuid) from public, anon;
grant execute on function public.get_project_profitability(uuid) to authenticated;
