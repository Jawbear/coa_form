-- Run once in the Supabase SQL Editor for a new project.
begin;

create table public.form_records (
  id integer generated always as identity primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  form_id text not null check (form_id in ('appendix61', 'appendix60', 'appendix32')),
  appendix text not null,
  form_title text not null,
  record_label text not null check (btrim(record_label) <> ''),
  reference_no text not null default '',
  entity_name text not null default '',
  fund_cluster text not null default '',
  payee_or_party text not null default '',
  record_date text not null default '',
  total_amount numeric(15,2) not null default 0,
  form_data jsonb not null check (jsonb_typeof(form_data) = 'object'),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index form_records_owner_idx on public.form_records (owner_id, id);

create function public.touch_form_record() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger form_record_updated before update on public.form_records
for each row execute function public.touch_form_record();

alter table public.form_records enable row level security;
revoke all on public.form_records from public, anon, authenticated;
grant select, insert, update, delete on public.form_records to authenticated;
grant usage on sequence public.form_records_id_seq to authenticated;

create policy "Read own forms" on public.form_records
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "Create own forms" on public.form_records
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "Edit own forms" on public.form_records
  for update to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy "Purge own trashed forms" on public.form_records
  for delete to authenticated using (owner_id = (select auth.uid()) and deleted_at is not null);

commit;
