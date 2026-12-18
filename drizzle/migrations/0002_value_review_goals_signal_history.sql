-- Value review: success goals per account, the date a value review was last prepared,
-- and a dated history of signals so CSAT, NPS, tickets and chargebacks can be charted.
-- Safe to run twice.

-- 1. Success goals
create table if not exists public.success_goals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.workspaces(id),
  account_id uuid not null references public.accounts(id) on delete cascade,
  goal text not null,
  metric text not null default 'none' check (metric in ('tpv','online_share','invoices_paid','chargeback_rate','none')),
  target numeric,
  due_on date,
  agreed_on date,
  source text not null default 'Call' check (source in ('Onboarding','QBR','Call')),
  status text not null default 'On track' check (status in ('On track','Met','Missed','Dropped')),
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists success_goals_ws_idx on public.success_goals (workspace_id);
create index if not exists success_goals_account_idx on public.success_goals (account_id);
grant select on public.success_goals to anon;
grant select, insert, update, delete on public.success_goals to authenticated;
grant all on public.success_goals to service_role;
alter table public.success_goals enable row level security;
drop policy if exists "Visitors read demo rows" on public.success_goals;
drop policy if exists "Members read rows" on public.success_goals;
drop policy if exists "Editors add rows" on public.success_goals;
drop policy if exists "Editors change rows" on public.success_goals;
drop policy if exists "Editors remove rows" on public.success_goals;
create policy "Visitors read demo rows" on public.success_goals for select to anon
  using (workspace_id = '00000000-0000-0000-0000-0000000000de');
create policy "Members read rows" on public.success_goals for select to authenticated
  using (workspace_id = '00000000-0000-0000-0000-0000000000de' or public.is_member(auth.uid()));
create policy "Editors add rows" on public.success_goals for insert to authenticated
  with check (workspace_id = '00000000-0000-0000-0000-000000000001' and public.can_edit_account(account_id));
create policy "Editors change rows" on public.success_goals for update to authenticated
  using (public.can_edit_account(account_id))
  with check (workspace_id = '00000000-0000-0000-0000-000000000001' and public.can_edit_account(account_id));
create policy "Editors remove rows" on public.success_goals for delete to authenticated
  using (public.can_edit_account(account_id));

-- 2. When the value review was last prepared (covered by the accounts update policy)
alter table public.accounts add column if not exists value_review_on date;

-- 3. Signal history: one row per account per day, written only by a trigger on signals
create table if not exists public.signal_history (
  account_id uuid not null references public.accounts(id) on delete cascade,
  as_of date not null,
  workspace_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.workspaces(id),
  logins_per_week numeric not null default 0,
  tickets_opened int not null default 0,
  tickets_escalated int not null default 0,
  complaints int not null default 0,
  csat numeric,
  nps int,
  billing_status text not null default 'Paid',
  chargeback_rate numeric not null default 0,
  primary key (account_id, as_of)
);
create index if not exists signal_history_ws_idx on public.signal_history (workspace_id);
grant select on public.signal_history to anon, authenticated;
grant all on public.signal_history to service_role;
alter table public.signal_history enable row level security;
drop policy if exists "Visitors read demo rows" on public.signal_history;
drop policy if exists "Members read rows" on public.signal_history;
create policy "Visitors read demo rows" on public.signal_history for select to anon
  using (workspace_id = '00000000-0000-0000-0000-0000000000de');
create policy "Members read rows" on public.signal_history for select to authenticated
  using (workspace_id = '00000000-0000-0000-0000-0000000000de' or public.is_member(auth.uid()));

create or replace function public.record_signal_history()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.signal_history (account_id, as_of, workspace_id, logins_per_week, tickets_opened, tickets_escalated,
    complaints, csat, nps, billing_status, chargeback_rate)
  values (new.account_id, new.as_of, new.workspace_id, new.logins_per_week, new.tickets_opened, new.tickets_escalated,
    new.complaints, new.csat, new.nps, new.billing_status, new.chargeback_rate)
  on conflict (account_id, as_of) do update set
    logins_per_week = excluded.logins_per_week, tickets_opened = excluded.tickets_opened,
    tickets_escalated = excluded.tickets_escalated, complaints = excluded.complaints, csat = excluded.csat,
    nps = excluded.nps, billing_status = excluded.billing_status, chargeback_rate = excluded.chargeback_rate;
  return new;
end $$;
revoke execute on function public.record_signal_history() from public, anon, authenticated;
drop trigger if exists signals_history on public.signals;
create trigger signals_history after insert or update on public.signals
  for each row execute function public.record_signal_history();

-- 4. Renewal prep gains "Prepare value review" 60 days before renewal (both workspaces, once)
update public.playbook_templates
set steps = (
  select jsonb_agg(s order by (s->>'offset')::int, (s->>'title' = 'Prepare value review') desc)
  from jsonb_array_elements(steps || '[{"title":"Prepare value review","title_fr":"Préparer la revue de valeur","offset":-60,"anchor":"renewal"}]'::jsonb) s
)
where key = 'renewal'
  and not exists (select 1 from jsonb_array_elements(steps) s where s->>'title' = 'Prepare value review');

-- 5. Demo data: monthly signal history, success goals and prepared value reviews
create or replace function public._vr(t text) returns numeric language sql immutable as $f$
  select (abs(hashtext(t)) % 10000) / 10000.0
$f$;

do $$
declare
  demo constant uuid := '00000000-0000-0000-0000-0000000000de';
  r record; k int; drift numeric; n int := 0; lang text;
  g_en text[] := array['Accept online payments by June','Grow monthly payment volume by 15%','Keep chargebacks under 0.5%','Move B2B customers to invoicing','Train all staff on the dashboard'];
  g_fr text[] := array['Accepter les paiements en ligne d''ici juin','Augmenter le volume mensuel de paiements de 15 %','Maintenir le taux d''impayés sous 0,5 %','Faire passer les clients B2B à la facturation','Former toute l''équipe au tableau de bord'];
  metrics text[] := array['online_share','tpv','chargeback_rate','invoices_paid','none'];
  sources text[] := array['Onboarding','QBR','Call'];
  gi int; st text;
  d0 date := coalesce((select demo_anchor from public.workspaces where id = '00000000-0000-0000-0000-0000000000de'), current_date);
begin
  if not exists (select 1 from public.signal_history where workspace_id = demo) then
    for r in select s.*, a.stage from public.signals s join public.accounts a on a.id = s.account_id where s.workspace_id = demo loop
      -- At-risk accounts looked healthier a year ago; others hover around today's values.
      drift := case when r.stage = 'At risk' then 1 else 0 end;
      for k in 1..11 loop
        insert into public.signal_history (account_id, as_of, workspace_id, logins_per_week, tickets_opened, tickets_escalated,
          complaints, csat, nps, billing_status, chargeback_rate)
        values (r.account_id, (r.as_of - make_interval(months => k))::date, demo,
          round(greatest(0, r.logins_per_week + drift * k * 0.3 + (public._vr(k::text || r.account_id::text || 'l') - 0.5))::numeric, 1),
          greatest(0, r.tickets_opened - round(drift * k * 0.4)::int + (case when public._vr(k::text || r.account_id::text || 't') > 0.8 then 1 else 0 end)),
          greatest(0, r.tickets_escalated - round(drift * k * 0.2)::int),
          greatest(0, r.complaints - round(drift * k * 0.2)::int),
          case when r.csat is null then null else round(least(5, greatest(1, r.csat + drift * k * 0.12 + (public._vr(k::text || r.account_id::text || 'c') - 0.5) * 0.3))::numeric, 1) end,
          case when r.nps is null then null else least(100, greatest(-100, r.nps + round(drift * k * 4 + (public._vr(k::text || r.account_id::text || 'n') - 0.5) * 10)::int)) end,
          case when k <= 2 then r.billing_status else 'Paid' end,
          round(greatest(0, r.chargeback_rate - drift * k * 0.08 + (public._vr(k::text || r.account_id::text || 'b') - 0.5) * 0.1)::numeric, 2))
        on conflict do nothing;
      end loop;
      insert into public.signal_history (account_id, as_of, workspace_id, logins_per_week, tickets_opened, tickets_escalated,
        complaints, csat, nps, billing_status, chargeback_rate)
      values (r.account_id, r.as_of, demo, r.logins_per_week, r.tickets_opened, r.tickets_escalated, r.complaints, r.csat, r.nps,
        r.billing_status, r.chargeback_rate)
      on conflict do nothing;
    end loop;
  end if;

  if not exists (select 1 from public.success_goals where workspace_id = demo) then
    for r in select a.* from public.accounts a where a.workspace_id = demo and a.stage <> 'Churned'
             order by abs(hashtext(a.id::text || 'goal')) limit 42 loop
      n := n + 1;
      lang := r.language;
      for gi in 1..(1 + (n % 2)) loop
        k := ((n + gi) % 5) + 1;
        st := case when r.stage = 'At risk' then (array['Missed','On track','Missed'])[(n % 3) + 1]
                   else (array['Met','On track','Met','On track','Missed','Met'])[((n + gi) % 6) + 1] end;
        insert into public.success_goals (workspace_id, account_id, goal, metric, target, due_on, agreed_on, source, status)
        values (demo, r.id, case when lang = 'FR' then g_fr[k] else g_en[k] end, metrics[k],
          case metrics[k] when 'tpv' then 15 when 'chargeback_rate' then 0.5 when 'online_share' then 20 when 'invoices_paid' then 10 else null end,
          case when st = 'On track' then (d0 + 30 + (n * 7) % 150) else (d0 - 10 - (n * 11) % 200) end,
          d0 - 120 - (n * 13) % 200, sources[(n % 3) + 1], st);
      end loop;
    end loop;

    -- Six accounts renewing within 90 days already have a value review prepared.
    update public.accounts set value_review_on = d0 - (3 + (abs(hashtext(id::text)) % 20))
    where id in (
      select a.id from public.accounts a
      where a.workspace_id = demo and a.stage not in ('Churned') and a.renewal_date between d0 and d0 + 90
      order by a.renewal_date limit 6);
    -- Make sure those six have at least one goal.
    insert into public.success_goals (workspace_id, account_id, goal, metric, target, due_on, agreed_on, source, status)
    select demo, a.id,
      case when a.language = 'FR' then 'Augmenter le volume mensuel de paiements de 15 %' else 'Grow monthly payment volume by 15%' end,
      'tpv', 15, d0 - 20, d0 - 300, 'QBR', 'Met'
    from public.accounts a
    where a.workspace_id = demo and a.value_review_on is not null
      and not exists (select 1 from public.success_goals g where g.account_id = a.id);
  end if;
end $$;
drop function if exists public._vr(text);
