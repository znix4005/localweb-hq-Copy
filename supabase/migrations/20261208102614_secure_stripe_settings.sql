create table if not exists public.stripe_settings (
  id text primary key default 'primary' check (id = 'primary'),
  secret_key_encrypted text not null,
  webhook_secret_encrypted text not null,
  mode text not null check (mode in ('test','live')),
  updated_at timestamptz not null default now(),
  configured_by uuid references auth.users(id) on delete set null
);

alter table public.stripe_settings enable row level security;
revoke all on table public.stripe_settings from anon, authenticated;
grant select, insert, update, delete on table public.stripe_settings to service_role;
