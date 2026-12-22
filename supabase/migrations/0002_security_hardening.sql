-- VYTRON security hardening for an existing Supabase project.
-- Move SECURITY DEFINER helpers out of the exposed public API schema.
-- Apply after 0001_initial_schema.sql.

create schema if not exists private authorization postgres;
revoke all on schema private from public;
revoke all on schema private from anon, authenticated;
grant usage on schema private to authenticated;

create or replace function private.is_company_member(target_company uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.company_members m
    where m.company_id = target_company and m.user_id = (select auth.uid())
  );
$$;

create or replace function private.has_company_role(target_company uuid, allowed public.member_role[])
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.company_members m
    where m.company_id = target_company
      and m.user_id = (select auth.uid())
      and m.role = any(allowed)
  );
$$;

revoke all on function private.is_company_member(uuid) from public, anon, authenticated;
revoke all on function private.has_company_role(uuid, public.member_role[]) from public, anon, authenticated;
-- RLS policies invoke these helpers as the authenticated caller.
grant execute on function private.is_company_member(uuid) to authenticated;
grant execute on function private.has_company_role(uuid, public.member_role[]) to authenticated;
grant execute on function private.is_company_member(uuid) to authenticated;
grant execute on function private.has_company_role(uuid, public.member_role[]) to authenticated;

-- Replace every RLS policy that used the old public helper functions.
drop policy if exists companies_select_member on public.companies;
create policy companies_select_member on public.companies for select to authenticated
using (owner_id = (select auth.uid()) or private.is_company_member(id));

drop policy if exists companies_update_admin on public.companies;
create policy companies_update_admin on public.companies for update to authenticated
using (private.has_company_role(id, array['owner','admin']::public.member_role[]))
with check (private.has_company_role(id, array['owner','admin']::public.member_role[]));

drop policy if exists members_select_company on public.company_members;
create policy members_select_company on public.company_members for select to authenticated
using (private.is_company_member(company_id));

drop policy if exists customers_select_member on public.customers;
create policy customers_select_member on public.customers for select to authenticated
using (private.is_company_member(company_id));
drop policy if exists customers_insert_member on public.customers;
create policy customers_insert_member on public.customers for insert to authenticated
with check (private.is_company_member(company_id) and created_by = (select auth.uid()));
drop policy if exists customers_update_member on public.customers;
create policy customers_update_member on public.customers for update to authenticated
using (private.is_company_member(company_id)) with check (private.is_company_member(company_id));
drop policy if exists customers_delete_admin on public.customers;
create policy customers_delete_admin on public.customers for delete to authenticated
using (private.has_company_role(company_id, array['owner','admin']::public.member_role[]));

drop policy if exists opportunities_select_member on public.opportunities;
create policy opportunities_select_member on public.opportunities for select to authenticated
using (private.is_company_member(company_id));
drop policy if exists opportunities_insert_member on public.opportunities;
create policy opportunities_insert_member on public.opportunities for insert to authenticated
with check (private.is_company_member(company_id) and created_by = (select auth.uid()));
drop policy if exists opportunities_update_member on public.opportunities;
create policy opportunities_update_member on public.opportunities for update to authenticated
using (private.is_company_member(company_id)) with check (private.is_company_member(company_id));
drop policy if exists opportunities_delete_admin on public.opportunities;
create policy opportunities_delete_admin on public.opportunities for delete to authenticated
using (private.has_company_role(company_id, array['owner','admin']::public.member_role[]));

drop policy if exists transactions_select_member on public.financial_transactions;
create policy transactions_select_member on public.financial_transactions for select to authenticated
using (private.is_company_member(company_id));
drop policy if exists transactions_insert_manager on public.financial_transactions;
create policy transactions_insert_manager on public.financial_transactions for insert to authenticated
with check (private.has_company_role(company_id, array['owner','admin','manager']::public.member_role[])
  and created_by = (select auth.uid()));
drop policy if exists transactions_update_manager on public.financial_transactions;
create policy transactions_update_manager on public.financial_transactions for update to authenticated
using (private.has_company_role(company_id, array['owner','admin','manager']::public.member_role[]))
with check (private.has_company_role(company_id, array['owner','admin','manager']::public.member_role[]));
drop policy if exists transactions_delete_admin on public.financial_transactions;
create policy transactions_delete_admin on public.financial_transactions for delete to authenticated
using (private.has_company_role(company_id, array['owner','admin']::public.member_role[]));

drop policy if exists tasks_select_member on public.tasks;
create policy tasks_select_member on public.tasks for select to authenticated
using (private.is_company_member(company_id));
drop policy if exists tasks_insert_member on public.tasks;
create policy tasks_insert_member on public.tasks for insert to authenticated
with check (private.is_company_member(company_id) and created_by = (select auth.uid()));
drop policy if exists tasks_update_member on public.tasks;
create policy tasks_update_member on public.tasks for update to authenticated
using (private.is_company_member(company_id)) with check (private.is_company_member(company_id));
drop policy if exists tasks_delete_admin on public.tasks;
create policy tasks_delete_admin on public.tasks for delete to authenticated
using (private.has_company_role(company_id, array['owner','admin']::public.member_role[]));

-- Remove the old helpers from the exposed public schema after policies switch.
revoke all on function public.is_company_member(uuid) from public, anon, authenticated;
revoke all on function public.has_company_role(uuid, public.member_role[]) from public, anon, authenticated;
drop function public.is_company_member(uuid);
drop function public.has_company_role(uuid, public.member_role[]);

-- Add indexes for foreign-key columns not covered by existing leading indexes.
create index if not exists companies_owner_id_idx on public.companies(owner_id);
create index if not exists customers_created_by_idx on public.customers(created_by);
create index if not exists opportunities_customer_id_idx on public.opportunities(customer_id);
create index if not exists opportunities_created_by_idx on public.opportunities(created_by);
create index if not exists financial_transactions_created_by_idx on public.financial_transactions(created_by);
create index if not exists tasks_assigned_to_idx on public.tasks(assigned_to);
create index if not exists tasks_created_by_idx on public.tasks(created_by);
