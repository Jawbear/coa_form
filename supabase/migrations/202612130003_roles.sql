begin;

create schema if not exists gam_private;
revoke all on schema gam_private from public, anon, authenticated;
grant usage on schema gam_private to authenticated;

-- Membership is granted by UUID. All other accounts have the User role.
create table gam_private.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table gam_private.admins enable row level security;
revoke all on gam_private.admins from public, anon, authenticated;

create function gam_private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from gam_private.admins where user_id = auth.uid())
$$;

create function gam_private.accounts()
returns table(user_id uuid, email text, is_admin boolean, confirmed boolean)
language sql stable security definer set search_path = '' as $$
  select u.id, u.email::text, a.user_id is not null, u.email_confirmed_at is not null
  from auth.users u left join gam_private.admins a on a.user_id = u.id
  where u.deleted_at is null and (u.id = auth.uid() or gam_private.is_admin())
  order by u.email, u.id
$$;

create function gam_private.set_admin(target_id uuid, make_admin boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  lock table gam_private.admins in share row exclusive mode;
  if not gam_private.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if target_id is null or make_admin is null or target_id = auth.uid() then
    raise exception 'Choose another account';
  end if;
  if make_admin then
    if not exists (select 1 from auth.users where id = target_id and email_confirmed_at is not null and deleted_at is null) then
      raise exception 'Choose a confirmed account';
    end if;
    insert into gam_private.admins (user_id) values (target_id) on conflict do nothing;
  else
    delete from gam_private.admins where user_id = target_id;
  end if;
end;
$$;

create function public.gam_accounts()
returns table(user_id uuid, email text, is_admin boolean, confirmed boolean)
language sql stable security invoker set search_path = '' as $$
  select * from gam_private.accounts()
$$;

create function public.gam_set_admin(target_id uuid, make_admin boolean) returns void
language sql security invoker set search_path = '' as $$
  select gam_private.set_admin(target_id, make_admin)
$$;

revoke execute on all functions in schema gam_private from public, anon;
grant execute on all functions in schema gam_private to authenticated;
revoke execute on function public.gam_accounts(), public.gam_set_admin(uuid, boolean) from public, anon;
grant execute on function public.gam_accounts(), public.gam_set_admin(uuid, boolean) to authenticated;

-- Keep the existing owner policies, including private workspaces and self-only inserts.
create policy "Admins read records" on public.form_records for select to authenticated
  using ((select gam_private.is_admin()));
create policy "Admins edit records" on public.form_records for update to authenticated
  using ((select gam_private.is_admin())) with check ((select gam_private.is_admin()));
create policy "Admins purge trashed records" on public.form_records for delete to authenticated
  using (deleted_at is not null and (select gam_private.is_admin()));

revoke update on public.form_records from authenticated;
grant update(form_id, appendix, form_title, record_label, reference_no, entity_name,
  fund_cluster, payee_or_party, record_date, total_amount, form_data, deleted_at)
  on public.form_records to authenticated;

commit;
