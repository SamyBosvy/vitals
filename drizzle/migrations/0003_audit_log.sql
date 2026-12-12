-- 0003: audit log for the CS Lead. Who changed an account's owner, revenue, stage or renewal,
-- its signals, or a renewal outcome, and when. Rows are written only by triggers; clients can read, never write.

create table if not exists public.audit_log (
  id bigserial primary key,
  workspace_id uuid not null references public.workspaces(id),
  account_id uuid,                -- no foreign key: entries outlive a deleted account
  entity text not null check (entity in ('account','signals','renewal_outcome')),
  entity_id uuid,
  action text not null check (action in ('insert','update','delete')),
  changes jsonb not null default '{}'::jsonb,   -- {"field": {"from": old, "to": new}}
  changed_by uuid,                -- auth user id, which is also the member id
  changed_at timestamptz not null default now()
);
create index if not exists audit_log_ws_time_idx on public.audit_log (workspace_id, changed_at desc);
create index if not exists audit_log_account_idx on public.audit_log (account_id, changed_at desc);
grant select on public.audit_log to anon, authenticated;
grant all on public.audit_log to service_role;
alter table public.audit_log enable row level security;
drop policy if exists "Visitors read demo audit" on public.audit_log;
drop policy if exists "CS Lead reads audit" on public.audit_log;
create policy "Visitors read demo audit" on public.audit_log for select to anon
  using (workspace_id = '00000000-0000-0000-0000-0000000000de');
create policy "CS Lead reads audit" on public.audit_log for select to authenticated
  using (workspace_id = '00000000-0000-0000-0000-0000000000de' or public.has_role(auth.uid(), 'owner'));

-- One trigger function for all three tables; the watched fields are passed as trigger arguments.
create or replace function public.audit_changes()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  old_j jsonb := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  new_j jsonb := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end;
  row_j jsonb := coalesce(new_j, old_j);
  diff jsonb := '{}'::jsonb;
  k text;
begin
  foreach k in array tg_argv loop
    -- JSON null and a missing row both count as "no value", so inserts only log fields that were set.
    if coalesce(old_j -> k, 'null'::jsonb) is distinct from coalesce(new_j -> k, 'null'::jsonb) then
      diff := diff || jsonb_build_object(k, jsonb_build_object('from', coalesce(old_j -> k, 'null'::jsonb), 'to', coalesce(new_j -> k, 'null'::jsonb)));
    end if;
  end loop;
  if diff = '{}'::jsonb then
    return null;
  end if;
  insert into public.audit_log (workspace_id, account_id, entity, entity_id, action, changes, changed_by)
  values (
    (row_j ->> 'workspace_id')::uuid,
    case when tg_table_name = 'accounts' then (row_j ->> 'id')::uuid else (row_j ->> 'account_id')::uuid end,
    case tg_table_name when 'accounts' then 'account' when 'signals' then 'signals' else 'renewal_outcome' end,
    coalesce((row_j ->> 'id')::uuid, (row_j ->> 'account_id')::uuid),
    lower(tg_op),
    diff,
    auth.uid()
  );
  return null;
end $$;
revoke execute on function public.audit_changes() from public, anon, authenticated;

drop trigger if exists accounts_audit on public.accounts;
create trigger accounts_audit after insert or update or delete on public.accounts
  for each row execute function public.audit_changes('name','owner_id','annual_revenue','stage','renewal_date','plan','segment','churn_reason','churned_on');

drop trigger if exists signals_audit on public.signals;
create trigger signals_audit after insert or update on public.signals
  for each row execute function public.audit_changes('csat','nps','billing_status','chargeback_rate','complaints','tickets_opened','tickets_escalated','logins_per_week','main_contact_left');

drop trigger if exists renewal_outcomes_audit on public.renewal_outcomes;
create trigger renewal_outcomes_audit after insert or update or delete on public.renewal_outcomes
  for each row execute function public.audit_changes('outcome','previous_revenue','new_revenue','churn_reason','recorded_on','renewal_date');
