create table if not exists public.customer_portal_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  email text not null,
  active boolean not null default true,
  password_set boolean not null default false,
  invited_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, customer_id)
);
create index if not exists customer_portal_accounts_customer_idx
  on public.customer_portal_accounts(organization_id, customer_id);
alter table public.customer_portal_accounts enable row level security;
revoke all on public.customer_portal_accounts from anon, authenticated;
create policy "Deny direct customer portal account access"
  on public.customer_portal_accounts
  for all to anon, authenticated
  using (false)
  with check (false);
