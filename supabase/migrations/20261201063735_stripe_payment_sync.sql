-- Stripe payment synchronization for LocalWeb HQ
create table if not exists public.stripe_payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  website_service_id uuid references public.website_service_records(id) on delete set null,
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text unique,
  stripe_invoice_id text unique,
  stripe_customer_id text,
  payment_type text not null default 'website',
  payment_stage text,
  description text,
  amount_total bigint not null default 0,
  amount_refunded bigint not null default 0,
  currency text not null default 'usd',
  status text not null default 'pending' check (status in ('pending','paid','failed','refunded','partially_refunded','canceled','unpaid')),
  paid_at timestamptz,
  refunded_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists stripe_payments_org_created_idx on public.stripe_payments(organization_id, created_at desc);
create index if not exists stripe_payments_customer_idx on public.stripe_payments(customer_id);
create index if not exists stripe_payments_service_idx on public.stripe_payments(website_service_id);
alter table public.stripe_payments enable row level security;
grant select on public.stripe_payments to authenticated;
drop policy if exists "Members can view stripe payments" on public.stripe_payments;
create policy "Members can view stripe payments" on public.stripe_payments for select to authenticated using (public.is_org_member(organization_id));

create table if not exists public.billing_subscriptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  website_service_id uuid references public.website_service_records(id) on delete set null,
  stripe_subscription_id text not null unique,
  stripe_customer_id text,
  status text not null default 'incomplete',
  product_type text not null default 'hosting',
  price_amount bigint,
  currency text not null default 'usd',
  interval text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  canceled_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists billing_subscriptions_org_idx on public.billing_subscriptions(organization_id, status);
alter table public.billing_subscriptions enable row level security;
grant select on public.billing_subscriptions to authenticated;
drop policy if exists "Members can view billing subscriptions" on public.billing_subscriptions;
create policy "Members can view billing subscriptions" on public.billing_subscriptions for select to authenticated using (public.is_org_member(organization_id));

create table if not exists public.stripe_webhook_events (
  id text primary key,
  event_type text not null,
  processed_at timestamptz not null default now()
);
alter table public.stripe_webhook_events enable row level security;
revoke all on public.stripe_webhook_events from anon, authenticated;
