-- Owner-managed PIN identities. Access only through trusted server-side code.
create table if not exists public.managed_pin_users (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  auth_user_id uuid not null unique references auth.users(id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) between 1 and 80),
  auth_email text not null unique,
  pin_hash text not null,
  active boolean not null default true,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists managed_pin_users_org_name_idx
  on public.managed_pin_users(organization_id, lower(display_name));
create index if not exists managed_pin_users_org_idx
  on public.managed_pin_users(organization_id, active);
alter table public.managed_pin_users enable row level security;
revoke all on public.managed_pin_users from anon, authenticated;
grant all on public.managed_pin_users to service_role;

create table if not exists public.pin_login_attempts (
  account_id uuid primary key references public.managed_pin_users(id) on delete cascade,
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.pin_login_attempts enable row level security;
revoke all on public.pin_login_attempts from anon, authenticated;
grant all on public.pin_login_attempts to service_role;
