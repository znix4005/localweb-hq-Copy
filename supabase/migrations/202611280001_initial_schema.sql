-- LocalWeb HQ initial multi-tenant schema
-- Apply this file in Supabase Dashboard -> SQL Editor.
-- This migration is intentionally explicit: no customer table is automatically exposed.

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.organization_memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  unique (organization_id, user_id),
  unique (id, organization_id)
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 160),
  contact_name text,
  email text,
  phone text,
  status text not null default 'active' check (status in ('active', 'inactive', 'prospect')),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organization_id)
);

create table if not exists public.websites (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid,
  name text not null check (char_length(trim(name)) between 1 and 160),
  domain text,
  status text not null default 'draft' check (status in ('draft', 'preview', 'live', 'paused', 'archived')),
  hosting_provider text,
  repository_url text,
  deployment_url text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organization_id),
  constraint websites_customer_same_org
    foreign key (customer_id, organization_id)
    references public.customers(id, organization_id)
    on delete set null (customer_id)
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid,
  website_id uuid,
  name text not null check (char_length(trim(name)) between 1 and 160),
  description text,
  status text not null default 'planned' check (status in ('planned', 'in_progress', 'review', 'completed', 'cancelled')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint projects_customer_same_org
    foreign key (customer_id, organization_id)
    references public.customers(id, organization_id)
    on delete set null (customer_id),
  constraint projects_website_same_org
    foreign key (website_id, organization_id)
    references public.websites(id, organization_id)
    on delete set null (website_id)
);

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null check (char_length(trim(action)) between 1 and 120),
  entity_type text,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists organization_memberships_user_idx
  on public.organization_memberships(user_id);
create index if not exists customers_org_created_idx
  on public.customers(organization_id, created_at desc);
create index if not exists websites_org_created_idx
  on public.websites(organization_id, created_at desc);
create index if not exists projects_org_status_idx
  on public.projects(organization_id, status);
create index if not exists activity_logs_org_created_idx
  on public.activity_logs(organization_id, created_at desc);

create or replace function public.is_org_member(target_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_memberships m
    where m.organization_id = target_org_id
      and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_org_role(target_org_id uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_memberships m
    where m.organization_id = target_org_id
      and m.user_id = (select auth.uid())
      and m.role = any(allowed_roles)
  );
$$;

create or replace function public.add_organization_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.organization_memberships (organization_id, user_id, role)
  values (new.id, new.created_by, 'owner');
  return new;
end;
$$;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'avatar_url', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute procedure public.handle_new_auth_user();

drop trigger if exists on_organization_created_owner on public.organizations;
create trigger on_organization_created_owner
  after insert on public.organizations
  for each row execute procedure public.add_organization_owner();

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute procedure public.set_updated_at();
drop trigger if exists organizations_set_updated_at on public.organizations;
create trigger organizations_set_updated_at before update on public.organizations
  for each row execute procedure public.set_updated_at();
drop trigger if exists customers_set_updated_at on public.customers;
create trigger customers_set_updated_at before update on public.customers
  for each row execute procedure public.set_updated_at();
drop trigger if exists websites_set_updated_at on public.websites;
create trigger websites_set_updated_at before update on public.websites
  for each row execute procedure public.set_updated_at();
drop trigger if exists projects_set_updated_at on public.projects;
create trigger projects_set_updated_at before update on public.projects
  for each row execute procedure public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_memberships enable row level security;
alter table public.customers enable row level security;
alter table public.websites enable row level security;
alter table public.projects enable row level security;
alter table public.activity_logs enable row level security;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "Members can view their organizations" on public.organizations;
create policy "Members can view their organizations"
  on public.organizations for select to authenticated
  using (public.is_org_member(id));

drop policy if exists "Authenticated users can create organizations" on public.organizations;
create policy "Authenticated users can create organizations"
  on public.organizations for insert to authenticated
  with check (created_by = (select auth.uid()));

drop policy if exists "Owners and admins can update organizations" on public.organizations;
create policy "Owners and admins can update organizations"
  on public.organizations for update to authenticated
  using (public.has_org_role(id, array['owner', 'admin']))
  with check (public.has_org_role(id, array['owner', 'admin']));

drop policy if exists "Owners can delete organizations" on public.organizations;
create policy "Owners can delete organizations"
  on public.organizations for delete to authenticated
  using (public.has_org_role(id, array['owner']));

drop policy if exists "Members can view organization memberships" on public.organization_memberships;
create policy "Members can view organization memberships"
  on public.organization_memberships for select to authenticated
  using (public.is_org_member(organization_id));
-- Membership writes are intentionally withheld until the invite/role-management
-- workflow is implemented with audited server-side actions.

drop policy if exists "Members can view customers" on public.customers;
create policy "Members can view customers"
  on public.customers for select to authenticated
  using (public.is_org_member(organization_id));

drop policy if exists "Owners and admins can create customers" on public.customers;
create policy "Owners and admins can create customers"
  on public.customers for insert to authenticated
  with check (
    public.has_org_role(organization_id, array['owner', 'admin'])
    and (created_by is null or created_by = (select auth.uid()))
  );

drop policy if exists "Owners and admins can update customers" on public.customers;
create policy "Owners and admins can update customers"
  on public.customers for update to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin']))
  with check (public.has_org_role(organization_id, array['owner', 'admin']));

drop policy if exists "Owners and admins can delete customers" on public.customers;
create policy "Owners and admins can delete customers"
  on public.customers for delete to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin']));

drop policy if exists "Members can view websites" on public.websites;
create policy "Members can view websites"
  on public.websites for select to authenticated
  using (public.is_org_member(organization_id));

drop policy if exists "Owners and admins can create websites" on public.websites;
create policy "Owners and admins can create websites"
  on public.websites for insert to authenticated
  with check (
    public.has_org_role(organization_id, array['owner', 'admin'])
    and (created_by is null or created_by = (select auth.uid()))
  );

drop policy if exists "Owners and admins can update websites" on public.websites;
create policy "Owners and admins can update websites"
  on public.websites for update to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin']))
  with check (public.has_org_role(organization_id, array['owner', 'admin']));

drop policy if exists "Owners and admins can delete websites" on public.websites;
create policy "Owners and admins can delete websites"
  on public.websites for delete to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin']));

drop policy if exists "Members can view projects" on public.projects;
create policy "Members can view projects"
  on public.projects for select to authenticated
  using (public.is_org_member(organization_id));

drop policy if exists "Owners and admins can create projects" on public.projects;
create policy "Owners and admins can create projects"
  on public.projects for insert to authenticated
  with check (
    public.has_org_role(organization_id, array['owner', 'admin'])
    and (created_by is null or created_by = (select auth.uid()))
  );

drop policy if exists "Owners and admins can update projects" on public.projects;
create policy "Owners and admins can update projects"
  on public.projects for update to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin']))
  with check (public.has_org_role(organization_id, array['owner', 'admin']));

drop policy if exists "Owners and admins can delete projects" on public.projects;
create policy "Owners and admins can delete projects"
  on public.projects for delete to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin']));

drop policy if exists "Members can view activity logs" on public.activity_logs;
create policy "Members can view activity logs"
  on public.activity_logs for select to authenticated
  using (public.is_org_member(organization_id));

drop policy if exists "Members can append activity logs" on public.activity_logs;
create policy "Members can append activity logs"
  on public.activity_logs for insert to authenticated
  with check (
    public.is_org_member(organization_id)
    and (actor_user_id is null or actor_user_id = (select auth.uid()))
  );
-- Activity logs are append-only: no update or delete policies are created.

revoke all on function public.is_org_member(uuid) from public, anon;
revoke all on function public.has_org_role(uuid, text[]) from public, anon;
grant execute on function public.is_org_member(uuid) to authenticated;
grant execute on function public.has_org_role(uuid, text[]) to authenticated;
revoke all on function public.add_organization_owner() from public, anon, authenticated;
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;

-- Explicit table grants: RLS remains the row-level authorization boundary.
grant select, insert, update, delete on public.organizations to authenticated;
grant select on public.organization_memberships to authenticated;
grant select, insert, update, delete on public.customers to authenticated;
grant select, insert, update, delete on public.websites to authenticated;
grant select, insert, update, delete on public.projects to authenticated;
grant select, insert on public.activity_logs to authenticated;
grant select, update on public.profiles to authenticated;
