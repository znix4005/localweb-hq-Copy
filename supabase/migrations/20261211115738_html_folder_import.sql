create table if not exists public.website_html_pages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  file_name text not null,
  page_path text not null,
  storage_path text not null,
  version integer not null default 1 check (version > 0),
  is_current boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (organization_id, storage_path)
);
create index if not exists website_html_pages_customer_idx
  on public.website_html_pages(organization_id, customer_id, is_current);
alter table public.website_html_pages enable row level security;
grant select, insert, update, delete on public.website_html_pages to authenticated;

drop policy if exists "Members view HTML website pages" on public.website_html_pages;
create policy "Members view HTML website pages" on public.website_html_pages
  for select to authenticated using (public.is_org_member(organization_id));
drop policy if exists "Admins create HTML website pages" on public.website_html_pages;
create policy "Admins create HTML website pages" on public.website_html_pages
  for insert to authenticated with check (
    public.has_org_role(organization_id, array['owner','admin']::text[])
    and (created_by is null or created_by = (select auth.uid()))
    and exists (
      select 1 from public.customers c
      where c.id = customer_id and c.organization_id = website_html_pages.organization_id
    )
  );
drop policy if exists "Admins update HTML website pages" on public.website_html_pages;
create policy "Admins update HTML website pages" on public.website_html_pages
  for update to authenticated
  using (public.has_org_role(organization_id, array['owner','admin']::text[]))
  with check (public.has_org_role(organization_id, array['owner','admin']::text[]));
drop policy if exists "Admins delete HTML website pages" on public.website_html_pages;
create policy "Admins delete HTML website pages" on public.website_html_pages
  for delete to authenticated using (public.has_org_role(organization_id, array['owner','admin']::text[]));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('website-html', 'website-html', false, 5242880, array['text/html','application/octet-stream'])
on conflict (id) do update set public = false, file_size_limit = 5242880,
  allowed_mime_types = array['text/html','application/octet-stream'];

drop policy if exists "Org admins upload HTML websites" on storage.objects;
create policy "Org admins upload HTML websites" on storage.objects for insert to authenticated
  with check (bucket_id = 'website-html'
    and public.has_org_role(((storage.foldername(name))[1])::uuid, array['owner','admin']::text[]));
drop policy if exists "Org members read HTML websites" on storage.objects;
create policy "Org members read HTML websites" on storage.objects for select to authenticated
  using (bucket_id = 'website-html'
    and public.is_org_member(((storage.foldername(name))[1])::uuid));
drop policy if exists "Org admins update HTML websites" on storage.objects;
create policy "Org admins update HTML websites" on storage.objects for update to authenticated
  using (bucket_id = 'website-html'
    and public.has_org_role(((storage.foldername(name))[1])::uuid, array['owner','admin']::text[]))
  with check (bucket_id = 'website-html'
    and public.has_org_role(((storage.foldername(name))[1])::uuid, array['owner','admin']::text[]));
drop policy if exists "Org admins delete HTML websites" on storage.objects;
create policy "Org admins delete HTML websites" on storage.objects for delete to authenticated
  using (bucket_id = 'website-html'
    and public.has_org_role(((storage.foldername(name))[1])::uuid, array['owner','admin']::text[]));
