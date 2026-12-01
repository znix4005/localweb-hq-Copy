-- LocalWeb HQ operations suite: tasks, customer requests, approvals, monitoring, invoices.
-- Apply in Supabase SQL Editor before using the Operations module.

alter table public.websites
  add column if not exists monitor_enabled boolean not null default true,
  add column if not exists last_check_at timestamptz,
  add column if not exists last_status_code integer,
  add column if not exists last_response_ms integer,
  add column if not exists last_error text,
  add column if not exists public_request_token text not null default encode(gen_random_bytes(24), 'hex'),
  add column if not exists tracking_id text not null default encode(gen_random_bytes(16), 'hex');

create unique index if not exists websites_public_request_token_uidx on public.websites(public_request_token);
create unique index if not exists websites_tracking_id_uidx on public.websites(tracking_id);

create table if not exists public.website_page_views (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  website_id uuid not null,
  page_path text not null check (char_length(page_path) <= 500),
  referrer_host text,
  visited_at timestamptz not null default now(),
  constraint website_page_views_site_same_org foreign key (website_id, organization_id)
    references public.websites(id, organization_id) on delete cascade
);
create index if not exists website_page_views_org_time_idx on public.website_page_views(organization_id, visited_at desc);
create index if not exists website_page_views_site_time_idx on public.website_page_views(website_id, visited_at desc);
alter table public.website_page_views enable row level security;
drop policy if exists "Members view website page views" on public.website_page_views;
create policy "Members view website page views" on public.website_page_views for select to authenticated
using (public.is_org_member(organization_id));
grant select on public.website_page_views to authenticated;
grant all on public.website_page_views to service_role;

create unique index if not exists projects_id_org_unique on public.projects(id, organization_id);

create table if not exists public.project_tasks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null,
  title text not null check (char_length(trim(title)) between 1 and 180),
  description text,
  status text not null default 'todo' check (status in ('todo','in_progress','blocked','done')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  assigned_to uuid references auth.users(id) on delete set null,
  due_date date,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint project_tasks_project_same_org foreign key (project_id, organization_id)
    references public.projects(id, organization_id) on delete cascade
);

create table if not exists public.change_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  website_id uuid,
  customer_id uuid,
  title text not null check (char_length(trim(title)) between 1 and 180),
  description text not null check (char_length(trim(description)) between 1 and 5000),
  status text not null default 'new' check (status in ('new','approved','in_progress','waiting_customer','completed','declined')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  requested_by_name text,
  requested_by_email text,
  internal_notes text,
  created_by uuid references auth.users(id) on delete set null,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint change_requests_website_same_org foreign key (website_id, organization_id)
    references public.websites(id, organization_id) on delete set null (website_id),
  constraint change_requests_customer_same_org foreign key (customer_id, organization_id)
    references public.customers(id, organization_id) on delete set null (customer_id)
);

create table if not exists public.approval_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  request_type text not null check (request_type in ('ai_file_change','publish','deployment','other')),
  title text not null check (char_length(trim(title)) between 1 and 180),
  description text,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  requested_by uuid references auth.users(id) on delete set null,
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  applied_at timestamptz,
  applied_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.website_monitor_checks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  website_id uuid not null,
  url text not null,
  status text not null check (status in ('up','down')),
  status_code integer,
  response_ms integer,
  error text,
  checked_at timestamptz not null default now(),
  constraint website_monitor_checks_site_same_org foreign key (website_id, organization_id)
    references public.websites(id, organization_id) on delete cascade
);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid,
  invoice_number text not null,
  status text not null default 'draft' check (status in ('draft','sent','paid','overdue','cancelled')),
  issue_date date not null default current_date,
  due_date date,
  amount_cents bigint not null default 0 check (amount_cents >= 0),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, invoice_number),
  constraint invoices_customer_same_org foreign key (customer_id, organization_id)
    references public.customers(id, organization_id) on delete set null (customer_id)
);

create index if not exists project_tasks_org_project_idx on public.project_tasks(organization_id, project_id, status);
create index if not exists change_requests_org_status_idx on public.change_requests(organization_id, status, created_at desc);
create index if not exists approval_requests_org_status_idx on public.approval_requests(organization_id, status, created_at desc);
create index if not exists website_monitor_checks_site_time_idx on public.website_monitor_checks(website_id, checked_at desc);
create index if not exists invoices_org_status_idx on public.invoices(organization_id, status, due_date);

do $$
declare t text;
begin
  foreach t in array array['project_tasks','change_requests','approval_requests','website_monitor_checks','invoices'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

drop policy if exists "Members view project tasks" on public.project_tasks;
create policy "Members view project tasks" on public.project_tasks for select to authenticated
using (public.is_org_member(organization_id));
drop policy if exists "Admins manage project tasks" on public.project_tasks;
create policy "Admins manage project tasks" on public.project_tasks for all to authenticated
using (public.has_org_role(organization_id, array['owner','admin']))
with check (public.has_org_role(organization_id, array['owner','admin']));

drop policy if exists "Members view change requests" on public.change_requests;
create policy "Members view change requests" on public.change_requests for select to authenticated
using (public.is_org_member(organization_id));
drop policy if exists "Members create change requests" on public.change_requests;
create policy "Members create change requests" on public.change_requests for insert to authenticated
with check (public.is_org_member(organization_id) and (created_by is null or created_by = (select auth.uid())));
drop policy if exists "Admins manage change requests" on public.change_requests;
create policy "Admins manage change requests" on public.change_requests for update to authenticated
using (public.has_org_role(organization_id, array['owner','admin']))
with check (public.has_org_role(organization_id, array['owner','admin']));

drop policy if exists "Members view approvals" on public.approval_requests;
create policy "Members view approvals" on public.approval_requests for select to authenticated
using (public.is_org_member(organization_id));
drop policy if exists "Members request approvals" on public.approval_requests;
create policy "Members request approvals" on public.approval_requests for insert to authenticated
with check (public.is_org_member(organization_id) and (requested_by is null or requested_by = (select auth.uid())));
drop policy if exists "Owners decide approvals" on public.approval_requests;
create policy "Owners decide approvals" on public.approval_requests for update to authenticated
using (public.has_org_role(organization_id, array['owner']))
with check (public.has_org_role(organization_id, array['owner']));

drop policy if exists "Members view monitor checks" on public.website_monitor_checks;
create policy "Members view monitor checks" on public.website_monitor_checks for select to authenticated
using (public.is_org_member(organization_id));

drop policy if exists "Members view invoices" on public.invoices;
create policy "Members view invoices" on public.invoices for select to authenticated
using (public.is_org_member(organization_id));
drop policy if exists "Admins manage invoices" on public.invoices;
create policy "Admins manage invoices" on public.invoices for all to authenticated
using (public.has_org_role(organization_id, array['owner','admin']))
with check (public.has_org_role(organization_id, array['owner','admin']));

drop trigger if exists project_tasks_set_updated_at on public.project_tasks;
create trigger project_tasks_set_updated_at before update on public.project_tasks
for each row execute procedure public.set_updated_at();
drop trigger if exists change_requests_set_updated_at on public.change_requests;
create trigger change_requests_set_updated_at before update on public.change_requests
for each row execute procedure public.set_updated_at();
drop trigger if exists invoices_set_updated_at on public.invoices;
create trigger invoices_set_updated_at before update on public.invoices
for each row execute procedure public.set_updated_at();

grant select, insert, update, delete on public.project_tasks to authenticated;
grant select, insert, update on public.change_requests to authenticated;
grant select, insert, update on public.approval_requests to authenticated;
grant select on public.website_monitor_checks to authenticated;
grant select, insert, update, delete on public.invoices to authenticated;

alter table public.managed_pin_users add column if not exists last_login_at timestamptz;
grant all on public.project_tasks, public.change_requests, public.approval_requests,
  public.website_monitor_checks, public.invoices to service_role;
