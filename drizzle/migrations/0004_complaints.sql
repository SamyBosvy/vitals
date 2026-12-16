-- Merchant complaints log (one row per complaint), the Redress tie-in: complaints as a churn signal.
create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.workspaces(id),
  account_id uuid not null references public.accounts(id) on delete cascade,
  opened_on date not null default current_date,
  category text not null check (category in ('payouts','fees','chargebacks','hardware','account_access','service','other')),
  channel text not null default 'email' check (channel in ('email','phone','chat','letter')),
  summary text not null default '' check (char_length(summary) <= 1000),
  status text not null default 'open' check (status in ('open','resolved','escalated')),
  resolved_on date,
  outcome text not null default '' check (char_length(outcome) <= 1000),
  redress_eur numeric not null default 0 check (redress_eur >= 0),
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists complaints_ws_idx on public.complaints (workspace_id);
create index if not exists complaints_account_idx on public.complaints (account_id, opened_on desc);
grant select on public.complaints to anon;
grant select, insert, update, delete on public.complaints to authenticated;
grant all on public.complaints to service_role;
alter table public.complaints enable row level security;
drop policy if exists "Visitors read demo rows" on public.complaints;
create policy "Visitors read demo rows" on public.complaints for select to anon using (workspace_id = '00000000-0000-0000-0000-0000000000de');
drop policy if exists "Members read rows" on public.complaints;
create policy "Members read rows" on public.complaints for select to authenticated using (workspace_id = '00000000-0000-0000-0000-0000000000de' or public.is_member(auth.uid()));
drop policy if exists "Editors add rows" on public.complaints;
create policy "Editors add rows" on public.complaints for insert to authenticated with check (workspace_id = '00000000-0000-0000-0000-000000000001' and public.can_edit_account(account_id));
drop policy if exists "Editors change rows" on public.complaints;
create policy "Editors change rows" on public.complaints for update to authenticated using (public.can_edit_account(account_id)) with check (workspace_id = '00000000-0000-0000-0000-000000000001' and public.can_edit_account(account_id));
drop policy if exists "Editors remove rows" on public.complaints;
create policy "Editors remove rows" on public.complaints for delete to authenticated using (public.can_edit_account(account_id));
