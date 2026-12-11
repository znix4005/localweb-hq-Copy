alter table public.website_html_pages
  add column if not exists site_type text not null default 'preview'
  check (site_type in ('preview','live'));

create index if not exists website_html_pages_current_slot_idx
  on public.website_html_pages(organization_id, customer_id, site_type, is_current);
