-- Allow trusted server-side owner actions to create and manage customer portal accounts.
-- Direct access from anon/authenticated remains blocked by RLS.
grant select, insert, update, delete on table public.customer_portal_accounts to service_role;
