-- One private, autosaved workspace per signed-in user.
begin;

create table if not exists public.form_workspaces (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  draft jsonb not null check (jsonb_typeof(draft) = 'object'),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);

alter table public.form_workspaces enable row level security;
revoke all on public.form_workspaces from public, anon, authenticated;
grant select, insert, update on public.form_workspaces to authenticated;

drop policy if exists "Own workspace" on public.form_workspaces;
create policy "Own workspace" on public.form_workspaces
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create or replace function public.touch_form_workspace() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists form_workspace_updated on public.form_workspaces;
create trigger form_workspace_updated before update on public.form_workspaces
for each row execute function public.touch_form_workspace();

commit;
