-- VYTRON initial multi-tenant schema for Supabase PostgreSQL.
-- Review and apply in a dedicated development project before production.
create extension if not exists pgcrypto;
create type public.member_role as enum ('owner','admin','manager','staff');
create type public.opportunity_stage as enum ('contact','qualified','proposal','negotiation','won','lost');
create type public.transaction_kind as enum ('income','expense');

create table public.companies (
 id uuid primary key default gen_random_uuid(),
 name text not null check (char_length(trim(name)) between 2 and 120),
 owner_id uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table public.company_members (
 company_id uuid not null references public.companies(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 role public.member_role not null default 'staff',
 created_at timestamptz not null default now(),
 primary key(company_id,user_id)
);
create table public.customers (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id) on delete cascade,
 name text not null check(char_length(trim(name)) between 1 and 160),
 email text, phone text, notes text,
 created_by uuid not null default auth.uid() references auth.users(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.opportunities (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id) on delete cascade,
 customer_id uuid references public.customers(id) on delete set null,
 title text not null check(char_length(trim(title)) between 1 and 160),
 estimated_value numeric(14,2) not null default 0 check(estimated_value >= 0),
 stage public.opportunity_stage not null default 'contact',
 expected_close_date date,
 created_by uuid not null default auth.uid() references auth.users(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.financial_transactions (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id) on delete cascade,
 description text not null check(char_length(trim(description)) between 1 and 180),
 amount numeric(14,2) not null check(amount > 0),
 kind public.transaction_kind not null,
 transaction_date date not null default current_date,
 category text,
 created_by uuid not null default auth.uid() references auth.users(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.tasks (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id) on delete cascade,
 title text not null check(char_length(trim(title)) between 1 and 180),
 details text, due_date date, is_completed boolean not null default false,
 assigned_to uuid references auth.users(id) on delete set null,
 created_by uuid not null default auth.uid() references auth.users(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index customers_company_name_idx on public.customers(company_id,name);
create index opportunities_company_stage_idx on public.opportunities(company_id,stage);
create index transactions_company_date_idx on public.financial_transactions(company_id,transaction_date desc);
create index tasks_company_due_idx on public.tasks(company_id,due_date);
create index company_members_user_idx on public.company_members(user_id);

create or replace function public.is_company_member(target_company uuid)
returns boolean language sql stable security definer set search_path=''
as $$ select exists(select 1 from public.company_members m where m.company_id=target_company and m.user_id=(select auth.uid())); $$;
create or replace function public.has_company_role(target_company uuid, allowed public.member_role[])
returns boolean language sql stable security definer set search_path=''
as $$ select exists(select 1 from public.company_members m where m.company_id=target_company and m.user_id=(select auth.uid()) and m.role=any(allowed)); $$;
-- Restrict direct RPC execution of SECURITY DEFINER helpers.
-- RLS policies still call these functions for authenticated requests.
revoke all on function public.is_company_member(uuid) from public, anon, authenticated;
revoke all on function public.has_company_role(uuid, public.member_role[]) from public, anon, authenticated;
grant execute on function public.is_company_member(uuid) to authenticated;
grant execute on function public.has_company_role(uuid, public.member_role[]) to authenticated;

-- Trigger-only helper; define it before restricting direct execution.
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path=''
as $ begin new.updated_at=now(); return new; end; $;
revoke all on function public.set_updated_at() from public, anon, authenticated;

create trigger companies_updated_at before update on public.companies for each row execute function public.set_updated_at();
create trigger customers_updated_at before update on public.customers for each row execute function public.set_updated_at();
create trigger opportunities_updated_at before update on public.opportunities for each row execute function public.set_updated_at();
create trigger transactions_updated_at before update on public.financial_transactions for each row execute function public.set_updated_at();
create trigger tasks_updated_at before update on public.tasks for each row execute function public.set_updated_at();

alter table public.companies enable row level security;
alter table public.company_members enable row level security;
alter table public.customers enable row level security;
alter table public.opportunities enable row level security;
alter table public.financial_transactions enable row level security;
alter table public.tasks enable row level security;

create policy companies_select_member on public.companies for select to authenticated using(owner_id=(select auth.uid()) or public.is_company_member(id));
create policy companies_insert_owner on public.companies for insert to authenticated with check(owner_id=(select auth.uid()));
create policy companies_update_admin on public.companies for update to authenticated using(public.has_company_role(id,array['owner','admin']::public.member_role[])) with check(public.has_company_role(id,array['owner','admin']::public.member_role[]));

-- Bootstrap only: user creates their company then inserts their own owner membership.
-- Inviting additional members must be a server-side, permission-checked workflow.
create policy members_select_company on public.company_members for select to authenticated using(public.is_company_member(company_id));
create policy members_insert_owner_bootstrap on public.company_members for insert to authenticated with check(
 user_id=(select auth.uid()) and role='owner'
 and exists(select 1 from public.companies c where c.id=company_id and c.owner_id=(select auth.uid()))
);

create policy customers_select_member on public.customers for select to authenticated using(public.is_company_member(company_id));
create policy customers_insert_member on public.customers for insert to authenticated with check(public.is_company_member(company_id) and created_by=(select auth.uid()));
create policy customers_update_member on public.customers for update to authenticated using(public.is_company_member(company_id)) with check(public.is_company_member(company_id));
create policy customers_delete_admin on public.customers for delete to authenticated using(public.has_company_role(company_id,array['owner','admin']::public.member_role[]));

create policy opportunities_select_member on public.opportunities for select to authenticated using(public.is_company_member(company_id));
create policy opportunities_insert_member on public.opportunities for insert to authenticated with check(public.is_company_member(company_id) and created_by=(select auth.uid()));
create policy opportunities_update_member on public.opportunities for update to authenticated using(public.is_company_member(company_id)) with check(public.is_company_member(company_id));
create policy opportunities_delete_admin on public.opportunities for delete to authenticated using(public.has_company_role(company_id,array['owner','admin']::public.member_role[]));

create policy transactions_select_member on public.financial_transactions for select to authenticated using(public.is_company_member(company_id));
create policy transactions_insert_manager on public.financial_transactions for insert to authenticated with check(public.has_company_role(company_id,array['owner','admin','manager']::public.member_role[]) and created_by=(select auth.uid()));
create policy transactions_update_manager on public.financial_transactions for update to authenticated using(public.has_company_role(company_id,array['owner','admin','manager']::public.member_role[])) with check(public.has_company_role(company_id,array['owner','admin','manager']::public.member_role[]));
create policy transactions_delete_admin on public.financial_transactions for delete to authenticated using(public.has_company_role(company_id,array['owner','admin']::public.member_role[]));

create policy tasks_select_member on public.tasks for select to authenticated using(public.is_company_member(company_id));
create policy tasks_insert_member on public.tasks for insert to authenticated with check(public.is_company_member(company_id) and created_by=(select auth.uid()));
create policy tasks_update_member on public.tasks for update to authenticated using(public.is_company_member(company_id)) with check(public.is_company_member(company_id));
create policy tasks_delete_admin on public.tasks for delete to authenticated using(public.has_company_role(company_id,array['owner','admin']::public.member_role[]));

-- No anonymous access and no public write policies.

-- Explicit privileges for the authenticated role; RLS remains the row-level gate.
grant select, insert, update on public.companies to authenticated;
grant select, insert on public.company_members to authenticated;
grant select, insert, update, delete on public.customers to authenticated;
grant select, insert, update, delete on public.opportunities to authenticated;
grant select, insert, update, delete on public.financial_transactions to authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
