-- VYTRON SaaS plans foundation.
-- Apply after 0001_initial_schema.sql and 0002_security_hardening.sql.
-- This migration defines plans and a safe default subscription record only.
-- It does not activate billing, collect payments, or enforce feature gates in the UI.

create table public.subscription_plans (
  code text primary key check (code in ('start','business','enterprise')),
  name text not null,
  monthly_price_brl numeric(10,2) not null check (monthly_price_brl >= 0),
  max_users integer not null check (max_users > 0),
  monthly_ai_requests integer not null check (monthly_ai_requests >= 0),
  features jsonb not null default '{}'::jsonb,
  is_public boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.subscription_plans
  (code, name, monthly_price_brl, max_users, monthly_ai_requests, features)
values
  ('start', 'VYTRON START', 49.90, 3, 50,
   '{"finance_basic":true,"crm_basic":true,"tasks":true,"reports_basic":true,"ai_assistant":true,"advanced_reports":false,"team_management":false,"integrations":false}'::jsonb),
  ('business', 'VYTRON BUSINESS', 149.90, 15, 500,
   '{"finance_basic":true,"crm_basic":true,"tasks":true,"reports_basic":true,"ai_assistant":true,"advanced_reports":true,"team_management":true,"integrations":false}'::jsonb),
  ('enterprise', 'VYTRON ENTERPRISE', 399.90, 1000, 2500,
   '{"finance_basic":true,"crm_basic":true,"tasks":true,"reports_basic":true,"ai_assistant":true,"advanced_reports":true,"team_management":true,"integrations":true}'::jsonb)
on conflict (code) do update set
  name = excluded.name,
  monthly_price_brl = excluded.monthly_price_brl,
  max_users = excluded.max_users,
  monthly_ai_requests = excluded.monthly_ai_requests,
  features = excluded.features;

create table public.company_subscriptions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null unique references public.companies(id) on delete cascade,
  plan_code text not null references public.subscription_plans(code),
  status text not null default 'trialing'
    check (status in ('trialing','active','past_due','canceled','incomplete')),
  trial_ends_at timestamptz not null default (now() + interval '14 days'),
  current_period_start timestamptz,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index company_subscriptions_plan_status_idx
  on public.company_subscriptions(plan_code, status);

alter table public.subscription_plans enable row level security;
alter table public.company_subscriptions enable row level security;

create policy subscription_plans_read_authenticated
  on public.subscription_plans for select to authenticated
  using (is_public = true);

create policy company_subscriptions_read_members
  on public.company_subscriptions for select to authenticated
  using (private.is_company_member(company_id));

grant select on public.subscription_plans to authenticated;
grant select on public.company_subscriptions to authenticated;
revoke insert, update, delete on public.subscription_plans from anon, authenticated;
revoke insert, update, delete on public.company_subscriptions from anon, authenticated;

-- Every new workspace starts on START trial. Plan changes must later go
-- through a trusted billing/server workflow, never a browser-side update.
create or replace function private.assign_default_company_subscription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.company_subscriptions (company_id, plan_code, status)
  values (new.id, 'start', 'trialing');
  return new;
end;
$$;

revoke all on function private.assign_default_company_subscription() from public, anon, authenticated;

drop trigger if exists companies_assign_default_subscription on public.companies;
create trigger companies_assign_default_subscription
  after insert on public.companies
  for each row execute function private.assign_default_company_subscription();

-- Server-side helper for future feature gates. It deliberately returns false
-- for expired trials and non-active subscriptions; billing integration is still pending.
create or replace function private.company_has_feature(target_company uuid, feature_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.company_subscriptions s
    join public.subscription_plans p on p.code = s.plan_code
    where s.company_id = target_company
      and private.is_company_member(target_company)
      and s.status in ('active','trialing')
      and (s.status = 'active' or s.trial_ends_at > now())
      and coalesce((p.features ->> feature_key)::boolean, false)
  );
$$;

revoke all on function private.company_has_feature(uuid, text) from public, anon, authenticated;
grant execute on function private.company_has_feature(uuid, text) to authenticated;

create or replace function private.company_plan_limits(target_company uuid)
returns table(plan_code text, max_users integer, monthly_ai_requests integer)
language sql
stable
security definer
set search_path = ''
as $$
  select p.code, p.max_users, p.monthly_ai_requests
  from public.company_subscriptions s
  join public.subscription_plans p on p.code = s.plan_code
  where s.company_id = target_company
    and private.is_company_member(target_company)
    and s.status in ('active','trialing')
    and (s.status = 'active' or s.trial_ends_at > now())
  limit 1;
$$;

revoke all on function private.company_plan_limits(uuid) from public, anon, authenticated;
grant execute on function private.company_plan_limits(uuid) to authenticated;
