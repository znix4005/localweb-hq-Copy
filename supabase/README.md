# LocalWeb HQ database setup

## Initial schema

The initial migration is:
`migrations/202611280001_initial_schema.sql`

It creates:
- profiles
- organizations
- organization_memberships
- customers
- websites
- projects
- activity_logs

It also installs RLS policies, helper functions, indexes, updated-at triggers,
a profile trigger for new Supabase Auth users, and an owner-membership trigger
when an organization is created.

## Apply to the Supabase project

1. Open the LocalWeb HQ project in the Supabase dashboard.
2. Open **SQL Editor**.
3. Create a new query.
4. Copy the complete contents of the migration file into the editor.
5. Review that the project shown is the intended LocalWeb HQ project.
6. Run the query.
7. Confirm it completes without errors.

Do not paste database passwords or secret/service-role keys into this repository,
SQL file, browser code, or chat.

## Important initial security boundaries

- All tenant-owned tables carry an `organization_id`.
- RLS is enabled on every application table.
- Organization creation automatically adds its creator as owner.
- Membership writes are intentionally disabled until a proper invitation and
  role-management workflow is implemented.
- Customer, website, and project mutations are initially limited to owners
  and admins. Members can read tenant data.
- Activity logs are append-only from the application.
- No service-role key is used by the browser client.

This is the first database foundation, not the complete production security
review. Before onboarding customers, add invitation flows, stronger audit
controls, integration secrets, backup/restore tests, and automated RLS tests.
