alter table public.customer_portal_accounts
  drop constraint if exists customer_portal_accounts_user_id_key;

create index if not exists customer_portal_accounts_user_idx
  on public.customer_portal_accounts(user_id, active);
