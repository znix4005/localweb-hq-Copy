-- Allow trusted server-side PIN account management to create workspace memberships.
grant usage on schema public to service_role;
grant select, insert, update, delete on table public.organization_memberships to service_role;
