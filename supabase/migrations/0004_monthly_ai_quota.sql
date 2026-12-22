-- VYTRON monthly AI quota enforcement.
-- Apply after 0001, 0002 and 0003. The Edge Function calls this RPC with the user's JWT.

create table public.ai_usage_monthly (
  company_id uuid not null references public.companies(id) on delete cascade,
  period_start date not null,
  used_count integer not null default 0 check (used_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (company_id, period_start)
);

alter table public.ai_usage_monthly enable row level security;
revoke all on public.ai_usage_monthly from public, anon, authenticated;

create or replace function public.consume_ai_request(target_company uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit integer;
  v_period date := date_trunc('month', now())::date;
  v_used integer;
begin
  if auth.uid() is null
     or not private.is_company_member(target_company) then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select p.monthly_ai_requests into v_limit
  from public.company_subscriptions s
  join public.subscription_plans p on p.code = s.plan_code
  where s.company_id = target_company
    and s.status in ('active', 'trialing')
    and (s.status = 'active' or s.trial_ends_at > now())
  limit 1;

  if v_limit is null then
    return jsonb_build_object('allowed', false, 'used', 0, 'monthly_limit', 0,
      'reason', 'subscription_inactive');
  end if;

  insert into public.ai_usage_monthly (company_id, period_start, used_count)
  values (target_company, v_period, 0)
  on conflict (company_id, period_start) do nothing;

  update public.ai_usage_monthly
     set used_count = used_count + 1, updated_at = now()
   where company_id = target_company
     and period_start = v_period
     and used_count < v_limit
  returning used_count into v_used;

  if v_used is null then
    select used_count into v_used
    from public.ai_usage_monthly
    where company_id = target_company and period_start = v_period;
    return jsonb_build_object('allowed', false, 'used', coalesce(v_used, v_limit),
      'monthly_limit', v_limit, 'reason', 'monthly_limit_reached');
  end if;

  return jsonb_build_object('allowed', true, 'used', v_used,
    'monthly_limit', v_limit, 'period_start', v_period);
end;
$$;

revoke all on function public.consume_ai_request(uuid) from public, anon;
grant execute on function public.consume_ai_request(uuid) to authenticated;

comment on table public.ai_usage_monthly is
  'Contador mensal de solicitações de IA por workspace; acesso somente pela função confiável.';
