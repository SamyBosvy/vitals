-- Role helpers answer only about the signed-in caller (or trusted server code).
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select (_user_id = auth.uid() or auth.role() = 'service_role')
    and exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
create or replace function public.is_member(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (_user_id = auth.uid() or auth.role() = 'service_role')
    and exists (select 1 from public.user_roles where user_id = _user_id)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;
revoke execute on function public.is_member(uuid) from public, anon;
grant execute on function public.is_member(uuid) to authenticated, service_role;

-- Members may edit only their name and title, and only while they still have access.
drop policy if exists "Members update their own name" on public.members;
create policy "Members update their own name" on public.members for update to authenticated
  using (user_id = (select auth.uid()) and workspace_id = '00000000-0000-0000-0000-000000000001' and (select public.is_member((select auth.uid()))))
  with check (user_id = (select auth.uid()) and id = (select auth.uid()) and workspace_id = '00000000-0000-0000-0000-000000000001' and (select public.is_member((select auth.uid()))));
revoke update on public.members from authenticated;
grant update (full_name, title) on public.members to authenticated;

-- Only the CS Lead can hand a task to someone else.
create or replace function public.guard_task_owner()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.has_role(auth.uid(), 'owner') then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if new.owner_id is distinct from old.owner_id then
      raise exception 'Only the CS Lead can reassign tasks' using errcode = '42501';
    end if;
  elsif new.owner_id is not null
    and new.owner_id <> auth.uid()
    and new.owner_id is distinct from (select a.owner_id from public.accounts a where a.id = new.account_id) then
    raise exception 'Only the CS Lead can assign tasks to someone else' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.guard_task_owner() from public, anon, authenticated;
drop trigger if exists tasks_guard_owner on public.tasks;
create trigger tasks_guard_owner before insert or update on public.tasks
  for each row execute function public.guard_task_owner();

-- Each invite carries a private set-up code; the sign-up check needs it.
alter table public.allowed_emails
  add column if not exists setup_token text not null
  default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');