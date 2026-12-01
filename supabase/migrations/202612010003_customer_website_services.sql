-- Customer website service tracking (not website hosting)
create table if not exists public.website_service_records (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  domain text,
  hosting_provider text,
  domain_registrar text,
  stage text not null default 'awaiting_customer' check (stage in ('awaiting_customer','setup','design','building','review','ready','live','paused')),
  payment_status text not null default 'not_sent' check (payment_status in ('not_sent','checkout_sent','paid','refunded')),
  price numeric(10,2),
  stripe_checkout_url text,
  stripe_reference text,
  maintenance_enabled boolean not null default false,
  maintenance_due_date date,
  domain_renewal_date date,
  next_follow_up date,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists website_service_records_org_idx on public.website_service_records(organization_id);
create index if not exists website_service_records_customer_idx on public.website_service_records(customer_id);
create index if not exists website_service_records_followup_idx on public.website_service_records(organization_id, next_follow_up);
alter table public.website_service_records enable row level security;
grant select, insert, update, delete on public.website_service_records to authenticated;
drop policy if exists "Members can view website service records" on public.website_service_records;
create policy "Members can view website service records" on public.website_service_records for select to authenticated using (public.is_org_member(organization_id));
drop policy if exists "Owners and admins can create website service records" on public.website_service_records;
create policy "Owners and admins can create website service records" on public.website_service_records for insert to authenticated with check (public.has_org_role(organization_id, array['owner','admin']::text[]) and (created_by is null or created_by = (select auth.uid())));
drop policy if exists "Owners and admins can update website service records" on public.website_service_records;
create policy "Owners and admins can update website service records" on public.website_service_records for update to authenticated using (public.has_org_role(organization_id, array['owner','admin']::text[])) with check (public.has_org_role(organization_id, array['owner','admin']::text[]));
drop policy if exists "Owners and admins can delete website service records" on public.website_service_records;
create policy "Owners and admins can delete website service records" on public.website_service_records for delete to authenticated using (public.has_org_role(organization_id, array['owner','admin']::text[]));
