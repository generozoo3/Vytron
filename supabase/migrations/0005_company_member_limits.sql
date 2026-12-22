-- VYTRON server-side seat limit enforcement.
-- Apply after migrations 0001 through 0004.
-- This protects membership inserts even if a future invite UI is manipulated.

create or replace function private.enforce_company_member_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max_users integer;
  v_status text;
  v_trial_ends_at timestamptz;
  v_member_count integer;
begin
  -- Serialize membership additions per company to prevent concurrent overbooking.
  perform 1
    from public.companies c
   where c.id = new.company_id
   for update;

  if not found then
    raise exception 'workspace not found' using errcode = '23503';
  end if;

  select p.max_users, s.status, s.trial_ends_at
    into v_max_users, v_status, v_trial_ends_at
    from public.company_subscriptions s
    join public.subscription_plans p on p.code = s.plan_code
   where s.company_id = new.company_id
   limit 1;

  if v_max_users is null
     or v_status not in ('active', 'trialing')
     or (v_status = 'trialing' and v_trial_ends_at <= now()) then
    raise exception 'workspace subscription inactive' using errcode = 'P0001';
  end if;

  select count(*)::integer into v_member_count
    from public.company_members m
   where m.company_id = new.company_id;

  if v_member_count >= v_max_users then
    raise exception 'workspace member limit reached' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

revoke all on function private.enforce_company_member_limit() from public, anon, authenticated;

drop trigger if exists company_members_enforce_plan_limit on public.company_members;
create trigger company_members_enforce_plan_limit
  before insert on public.company_members
  for each row execute function private.enforce_company_member_limit();

comment on function private.enforce_company_member_limit() is
  'Rejects membership inserts when a workspace subscription is inactive or its plan seat limit is reached.';
