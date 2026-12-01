-- Persistent, private AI memory for each workspace member.
create table if not exists public.ai_memories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  memory text not null default '' check (char_length(memory) <= 8000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create index if not exists ai_memories_org_user_idx
  on public.ai_memories(organization_id, user_id);

alter table public.ai_memories enable row level security;

drop policy if exists "Users can view their own AI memory" on public.ai_memories;
create policy "Users can view their own AI memory"
  on public.ai_memories for select to authenticated
  using (user_id = (select auth.uid()) and public.is_org_member(organization_id));

drop policy if exists "Users can create their own AI memory" on public.ai_memories;
create policy "Users can create their own AI memory"
  on public.ai_memories for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_org_member(organization_id));

drop policy if exists "Users can update their own AI memory" on public.ai_memories;
create policy "Users can update their own AI memory"
  on public.ai_memories for update to authenticated
  using (user_id = (select auth.uid()) and public.is_org_member(organization_id))
  with check (user_id = (select auth.uid()) and public.is_org_member(organization_id));

drop policy if exists "Users can delete their own AI memory" on public.ai_memories;
create policy "Users can delete their own AI memory"
  on public.ai_memories for delete to authenticated
  using (user_id = (select auth.uid()) and public.is_org_member(organization_id));

drop trigger if exists ai_memories_set_updated_at on public.ai_memories;
create trigger ai_memories_set_updated_at before update on public.ai_memories
  for each row execute procedure public.set_updated_at();

grant select, insert, update, delete on public.ai_memories to authenticated;
