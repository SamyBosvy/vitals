create type public.app_role as enum ('owner','csm','viewer');

create table public.workspaces (
  id uuid primary key,
  name text not null,
  is_demo boolean not null default false,
  demo_anchor date
);
grant select on public.workspaces to anon, authenticated;
grant all on public.workspaces to service_role;
alter table public.workspaces enable row level security;
create policy "Anyone can read workspaces" on public.workspaces for select to anon, authenticated using (true);
insert into public.workspaces (id, name, is_demo, demo_anchor) values
  ('00000000-0000-0000-0000-000000000001', 'Vitals', false, null),
  ('00000000-0000-0000-0000-0000000000de', 'Northwind Payments', true, current_date);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
create or replace function public.is_member(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;
revoke execute on function public.is_member(uuid) from public, anon;
grant execute on function public.is_member(uuid) to authenticated, service_role;

create policy "Users read their own role" on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'owner'));

create table public.allowed_emails (
  email text primary key check (email = lower(email)),
  role public.app_role not null default 'csm',
  invited_by uuid,
  invited_at timestamptz not null default now(),
  revoked_at timestamptz,
  email_sent boolean not null default false,
  email_error text
);
grant select on public.allowed_emails to authenticated;
grant all on public.allowed_emails to service_role;
alter table public.allowed_emails enable row level security;
create policy "Owner reads invites" on public.allowed_emails for select to authenticated
  using (public.has_role(auth.uid(), 'owner'));

create table public.members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.workspaces(id),
  user_id uuid unique,
  full_name text not null,
  email text,
  title text,
  created_at timestamptz not null default now()
);
create index members_workspace_idx on public.members (workspace_id);
grant select on public.members to anon;
grant select, insert, update, delete on public.members to authenticated;
grant all on public.members to service_role;
alter table public.members enable row level security;
create policy "Visitors read demo members" on public.members for select to anon
  using (workspace_id = '00000000-0000-0000-0000-0000000000de');
create policy "Members read members" on public.members for select to authenticated
  using (workspace_id = '00000000-0000-0000-0000-0000000000de' or public.is_member(auth.uid()));
create policy "Members update their own name" on public.members for update to authenticated
  using (user_id = auth.uid() and workspace_id = '00000000-0000-0000-0000-000000000001')
  with check (user_id = auth.uid() and id = auth.uid() and workspace_id = '00000000-0000-0000-0000-000000000001');

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare r public.allowed_emails;
begin
  select * into r from public.allowed_emails where email = lower(trim(new.email)) and revoked_at is null;
  if not found then
    raise exception 'This email has not been invited to Vitals';
  end if;
  insert into public.members (id, workspace_id, user_id, full_name, email)
  values (new.id, '00000000-0000-0000-0000-000000000001', new.id,
          coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), split_part(new.email, '@', 1)), lower(trim(new.email)));
  insert into public.user_roles (user_id, role) values (new.id, r.role);
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.workspaces(id),
  name text not null,
  sector text not null default 'retail' check (sector in ('cafe','retail','beauty','trades','ecommerce','services')),
  mcc text,
  segment text not null default 'SMB' check (segment in ('SMB','Mid-market')),
  country text not null default 'FR',
  language text not null default 'EN' check (language in ('FR','EN')),
  plan text not null default 'Starter' check (plan in ('Starter','Growth','Scale')),
  annual_revenue numeric not null default 0,
  contract_start date,
  renewal_date date,
  owner_id uuid references public.members(id) on delete set null,
  stage text not null default 'Onboarding' check (stage in ('Onboarding','Adoption','Mature','At risk','Churned')),
  churn_reason text,
  churned_on date,
  notes text not null default '',
  created_at timestamptz not null default now()
);
create index accounts_workspace_idx on public.accounts (workspace_id);
create index accounts_owner_idx on public.accounts (owner_id);
grant select on public.accounts to anon;
grant select, insert, update, delete on public.accounts to authenticated;
grant all on public.accounts to service_role;
alter table public.accounts enable row level security;

create or replace function public.can_edit_account(_account_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.accounts a
    where a.id = _account_id
      and a.workspace_id = '00000000-0000-0000-0000-000000000001'
      and (public.has_role(auth.uid(), 'owner')
        or (public.has_role(auth.uid(), 'csm') and a.owner_id = auth.uid()))
  )
$$;
revoke execute on function public.can_edit_account(uuid) from public, anon;
grant execute on function public.can_edit_account(uuid) to authenticated, service_role;

create policy "Visitors read demo accounts" on public.accounts for select to anon
  using (workspace_id = '00000000-0000-0000-0000-0000000000de');
create policy "Members read accounts" on public.accounts for select to authenticated
  using (workspace_id = '00000000-0000-0000-0000-0000000000de' or public.is_member(auth.uid()));
create policy "Lead and CSMs add accounts" on public.accounts for insert to authenticated
  with check (workspace_id = '00000000-0000-0000-0000-000000000001'
    and (public.has_role(auth.uid(), 'owner') or (public.has_role(auth.uid(), 'csm') and owner_id = auth.uid())));
create policy "Lead edits all, CSMs edit their own" on public.accounts for update to authenticated
  using (public.can_edit_account(id))
  with check (workspace_id = '00000000-0000-0000-0000-000000000001'
    and (public.has_role(auth.uid(), 'owner') or (public.has_role(auth.uid(), 'csm') and owner_id = auth.uid())));
create policy "Lead deletes accounts" on public.accounts for delete to authenticated
  using (workspace_id = '00000000-0000-0000-0000-000000000001' and public.has_role(auth.uid(), 'owner'));
create policy "Lead manages members" on public.members for all to authenticated
  using (workspace_id = '00000000-0000-0000-0000-000000000001' and public.has_role(auth.uid(), 'owner'))
  with check (workspace_id = '00000000-0000-0000-0000-000000000001' and public.has_role(auth.uid(), 'owner'));

create table public.account_products (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.workspaces(id),
  account_id uuid not null references public.accounts(id) on delete cascade,
  product text not null check (product in ('card_reader','online_checkout','invoicing')),
  activated_on date,
  active_30d boolean not null default true,
  monthly_tpv numeric not null default 0,
  unique (account_id, product)
);
create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.workspaces(id),
  account_id uuid not null references public.accounts(id) on delete cascade,
  name text not null,
  role text not null default '',
  email text not null default '',
  is_owner boolean not null default false,
  is_decision_maker boolean not null default false
);
create table public.tpv_monthly (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.workspaces(id),
  account_id uuid not null references public.accounts(id) on delete cascade,
  month date not null,
  tpv numeric not null default 0,
  unique (account_id, month)
);
create table public.signals (
  account_id uuid primary key references public.accounts(id) on delete cascade,
  workspace_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.workspaces(id),
  as_of date not null default current_date,
  logins_per_week numeric not null default 0,
  last_login date,
  tickets_opened int not null default 0,
  tickets_escalated int not null default 0,
  complaints int not null default 0,
  csat numeric,
  nps int,
  billing_status text not null default 'Paid' check (billing_status in ('Paid','Overdue')),
  chargeback_rate numeric not null default 0,
  last_contact date,
  main_contact_left boolean not null default false
);
create table public.activities (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.workspaces(id),
  account_id uuid not null references public.accounts(id) on delete cascade,
  type text not null check (type in ('note','call','meeting','qbr','email')),
  occurred_on date not null default current_date,
  summary text not null default '',
  outcome text not null default '',
  author_id uuid
);
create table public.alert_states (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.workspaces(id),
  account_id uuid not null references public.accounts(id) on delete cascade,
  type text not null,
  status text not null check (status in ('snoozed','resolved')),
  snoozed_until date,
  note text not null default '',
  updated_by uuid,
  updated_at timestamptz not null default now(),
  unique (account_id, type)
);
create table public.playbook_templates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.workspaces(id),
  key text not null default 'custom',
  name text not null,
  name_fr text,
  description text not null default '',
  description_fr text,
  steps jsonb not null default '[]'::jsonb
);
create index playbook_templates_workspace_idx on public.playbook_templates (workspace_id);
create table public.playbook_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.workspaces(id),
  account_id uuid not null references public.accounts(id) on delete cascade,
  template_id uuid references public.playbook_templates(id) on delete set null,
  name text not null,
  name_fr text,
  started_on date not null default current_date,
  started_by uuid,
  status text not null default 'active' check (status in ('active','done','cancelled'))
);
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.workspaces(id),
  account_id uuid not null references public.accounts(id) on delete cascade,
  run_id uuid references public.playbook_runs(id) on delete cascade,
  title text not null,
  title_fr text,
  due_date date not null,
  owner_id uuid references public.members(id) on delete set null,
  done_at timestamptz
);
create index tasks_run_idx on public.tasks (run_id);
create index tasks_owner_idx on public.tasks (owner_id);
create table public.renewal_outcomes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.workspaces(id),
  account_id uuid not null references public.accounts(id) on delete cascade,
  renewal_date date,
  outcome text not null check (outcome in ('Renewed','Downgraded','Expanded','Churned')),
  previous_revenue numeric not null default 0,
  new_revenue numeric not null default 0,
  churn_reason text,
  recorded_on date not null default current_date,
  recorded_by uuid
);
create table public.score_history (
  account_id uuid not null references public.accounts(id) on delete cascade,
  day date not null,
  workspace_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.workspaces(id),
  score int not null,
  primary key (account_id, day)
);
create index score_history_ws_day_idx on public.score_history (workspace_id, day);
create table public.settings (
  workspace_id uuid primary key references public.workspaces(id),
  health_weights jsonb not null,
  expansion_rules jsonb not null
);

do $$
declare t text;
begin
  foreach t in array array['account_products','contacts','tpv_monthly','signals','activities','alert_states','playbook_runs','tasks','renewal_outcomes'] loop
    execute format('create index %I on public.%I (workspace_id)', t || '_ws_idx', t);
    if t <> 'signals' then execute format('create index %I on public.%I (account_id)', t || '_account_idx', t); end if;
    execute format('grant select on public.%I to anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "Visitors read demo rows" on public.%I for select to anon using (workspace_id = ''00000000-0000-0000-0000-0000000000de'')', t);
    execute format('create policy "Members read rows" on public.%I for select to authenticated using (workspace_id = ''00000000-0000-0000-0000-0000000000de'' or public.is_member(auth.uid()))', t);
    execute format('create policy "Editors add rows" on public.%I for insert to authenticated with check (workspace_id = ''00000000-0000-0000-0000-000000000001'' and public.can_edit_account(account_id))', t);
    execute format('create policy "Editors change rows" on public.%I for update to authenticated using (public.can_edit_account(account_id)) with check (workspace_id = ''00000000-0000-0000-0000-000000000001'' and public.can_edit_account(account_id))', t);
    execute format('create policy "Editors remove rows" on public.%I for delete to authenticated using (public.can_edit_account(account_id))', t);
  end loop;
  foreach t in array array['score_history','playbook_templates','settings'] loop
    execute format('grant select on public.%I to anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "Visitors read demo rows" on public.%I for select to anon using (workspace_id = ''00000000-0000-0000-0000-0000000000de'')', t);
    execute format('create policy "Members read rows" on public.%I for select to authenticated using (workspace_id = ''00000000-0000-0000-0000-0000000000de'' or public.is_member(auth.uid()))', t);
  end loop;
  foreach t in array array['playbook_templates','settings'] loop
    execute format('create policy "Lead manages rows" on public.%I for all to authenticated using (workspace_id = ''00000000-0000-0000-0000-000000000001'' and public.has_role(auth.uid(), ''owner'')) with check (workspace_id = ''00000000-0000-0000-0000-000000000001'' and public.has_role(auth.uid(), ''owner''))', t);
  end loop;
end $$;

insert into public.settings (workspace_id, health_weights, expansion_rules)
select id,
  '{"tpv":30,"adoption":20,"support":20,"engagement":15,"billing":15}'::jsonb,
  '{"reader_no_checkout":{"enabled":true,"min_reader_tpv":15000},"checkout_no_invoicing":{"enabled":true},"growth_entry_plan":{"enabled":true,"min_growth_pct":20}}'::jsonb
from public.workspaces;

insert into public.playbook_templates (workspace_id, key, name, name_fr, description, description_fr, steps)
select w.id, v.key, v.name, v.name_fr, v.description, v.description_fr, v.steps::jsonb
from public.workspaces w cross join (values
  ('onboarding', 'Onboarding (first 30 days)', 'Mise en route (30 premiers jours)', 'Get a new merchant live and using their products.', 'Accompagner la mise en route d''un nouveau commerçant et l''aider à utiliser ses produits.',
   '[{"title":"Welcome call and goals","title_fr":"Appel de bienvenue et objectifs","offset":0,"anchor":"start"},{"title":"Confirm first payments are flowing","title_fr":"Vérifier que les premiers paiements sont bien encaissés","offset":3,"anchor":"start"},{"title":"Dashboard walkthrough with the owner","title_fr":"Présentation du tableau de bord au gérant","offset":7,"anchor":"start"},{"title":"Check product activation and usage","title_fr":"Vérifier l''activation et l''usage des produits","offset":14,"anchor":"start"},{"title":"30-day review","title_fr":"Bilan à 30 jours","offset":30,"anchor":"start"}]'),
  ('at_risk', 'At-risk rescue', 'Plan de redressement (compte à risque)', 'Understand what changed and agree a recovery plan.', 'Comprendre ce qui a changé et convenir d''un plan de redressement.',
   '[{"title":"Review score drivers and recent tickets","title_fr":"Analyser les facteurs du score et les tickets récents","offset":0,"anchor":"start"},{"title":"Call the decision-maker","title_fr":"Appeler le décideur","offset":1,"anchor":"start"},{"title":"Agree a recovery plan with dates","title_fr":"Convenir d''un plan de redressement daté","offset":3,"anchor":"start"},{"title":"Resolve open tickets and complaints","title_fr":"Résoudre les tickets et réclamations ouverts","offset":7,"anchor":"start"},{"title":"Follow-up call to confirm progress","title_fr":"Appel de suivi pour confirmer les progrès","offset":14,"anchor":"start"},{"title":"Reassess health and close or escalate","title_fr":"Réévaluer la santé du compte, puis clôturer ou alerter le responsable CS","offset":30,"anchor":"start"}]'),
  ('renewal', 'Renewal prep (90 / 60 / 30 days)', 'Préparation du renouvellement (90 / 60 / 30 jours)', 'Prepare the renewal well before the contract date.', 'Préparer le renouvellement bien avant la date du contrat.',
   '[{"title":"Review usage, health and pricing","title_fr":"Faire le point sur l''usage, la santé et la tarification","offset":-90,"anchor":"renewal"},{"title":"Business review with the decision-maker","title_fr":"Revue d''activité avec le décideur","offset":-60,"anchor":"renewal"},{"title":"Share the renewal proposal","title_fr":"Envoyer la proposition de renouvellement","offset":-45,"anchor":"renewal"},{"title":"Confirm terms and handle objections","title_fr":"Confirmer les conditions et traiter les objections","offset":-30,"anchor":"renewal"},{"title":"Record the renewal outcome","title_fr":"Enregistrer le résultat du renouvellement","offset":-7,"anchor":"renewal"}]'),
  ('contact_change', 'Main contact change', 'Changement de contact principal', 'Rebuild the relationship when the main contact leaves.', 'Reconstruire la relation quand le contact principal part.',
   '[{"title":"Identify the new main contact","title_fr":"Identifier le nouveau contact principal","offset":0,"anchor":"start"},{"title":"Intro call and re-confirm goals","title_fr":"Appel de présentation et validation des objectifs","offset":2,"anchor":"start"},{"title":"Repeat the dashboard walkthrough","title_fr":"Refaire la présentation du tableau de bord","offset":7,"anchor":"start"},{"title":"Update contacts and check logins","title_fr":"Mettre à jour les contacts et vérifier les connexions","offset":14,"anchor":"start"}]'),
  ('expansion', 'Expansion (add a product)', 'Développement du compte (ajout d''un produit)', 'Introduce the next product with the account''s own numbers.', 'Présenter le produit suivant avec les chiffres du compte.',
   '[{"title":"Validate the fit using account data","title_fr":"Valider la pertinence avec les données du compte","offset":0,"anchor":"start"},{"title":"Share the product overview with the decision-maker","title_fr":"Présenter le produit au décideur","offset":2,"anchor":"start"},{"title":"Demo or trial activation","title_fr":"Démonstration ou activation à l''essai","offset":7,"anchor":"start"},{"title":"Agree pricing and activate","title_fr":"Convenir du tarif et activer","offset":14,"anchor":"start"},{"title":"Check first-month usage","title_fr":"Vérifier l''usage du premier mois","offset":30,"anchor":"start"}]')
) as v(key, name, name_fr, description, description_fr, steps);

insert into public.members (id, workspace_id, full_name, email, title) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000de', 'Claire Martin', 'claire.martin@northwind.example', 'CS Lead'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000de', 'Liam O''Connor', 'liam.oconnor@northwind.example', 'CSM'),
  ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000de', 'Sanne de Vries', 'sanne.devries@northwind.example', 'CSM'),
  ('00000000-0000-0000-0000-0000000000c4', '00000000-0000-0000-0000-0000000000de', 'Diego Navarro', 'diego.navarro@northwind.example', 'CSM');

create function public._r(i int, k text) returns numeric language sql immutable as $$
  select (abs(hashtext(i::text || ':' || k)) % 10000) / 10000.0
$$;

do $$
declare
  demo constant uuid := '00000000-0000-0000-0000-0000000000de';
  d0 date := current_date;
  m0 date := date_trunc('month', current_date)::date;
  csm uuid[] := array['00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-0000000000c3','00000000-0000-0000-0000-0000000000c4']::uuid[];
  places text[] := array['Montmartre','Sablon','Liffey','Jordaan','Gràcia','Bellecour','Meir','Galway Bay','Vondel','Triana','Saint-Malo','Ixelles','Temple Lane','Prinsengracht','Malasaña','Vieux-Port','Graslei','Kinsale','Maas','Ruzafa','Lumière','Louise','Howth','Dommel','Bilbao'];
  countries text[] := array['FR','BE','IE','NL','ES'];
  sectors text[] := array['cafe','retail','beauty','trades','ecommerce','services'];
  mccs text[] := array['5812','5651','7230','1711','5399','8931'];
  stems text[] := array['Café','Bistro','Brasserie','Espresso Bar','Bakery',
    'Boutique','Atelier','Concept Store','Bookshop','Maison',
    'Salon','Studio Beauté','Barbers','Spa','Hair Lab',
    'Plumbing','Electric','Rénovation','Roofing','Carpentry',
    'Outdoor Shop','Cycles Online','Home Goods','Vinyl Store','Tea Company',
    'Accounting','Legal','Architects','Consulting','Design Studio'];
  firsts text[] := array['Camille','Julien','Élodie','Antoine','Lotte','Maxime','Charlotte','Thomas','Aoife','Conor','Niamh','Declan','Femke','Daan','Sophie','Ruben','Lucía','Javier','Marta','Pablo'];
  lasts text[] := array['Durand','Lefèvre','Moreau','Garnier','Peeters','Janssens','Dubois','Claes','Murphy','Byrne','Walsh','Doyle','Bakker','Visser','Smit','Mulder','García','Romero','Vidal','Ortega'];
  reasons text[] := array['Price','Missing feature','Poor adoption','Support experience','Moved to competitor','Went out of business','Acquired','Other'];
  roles text[] := array['Owner','Managing director','Finance manager','Operations manager'];
  i int; s int; j int; c int; b int; k int; h int;
  arch text; seg text; pl text; nm text; stg text;
  forced boolean; grow boolean; onb boolean;
  t numeric; base numeric; rev numeric; latest numeric; mult numeric; hr numeric;
  aid uuid; rid uuid; tid uuid;
  cstart date; rdate date; churned date; lc date;
  has_r boolean; has_c boolean; has_i boolean; np int;
  step jsonb;
begin
  for i in 0..149 loop
    s := i % 6; j := i / 6; c := j % 5;
    b := floor(public._r(i,'arch') * 100)::int;
    arch := case when b < 7 then 'churned' when b < 19 then 'red' when b < 42 then 'amber' else 'green' end;
    forced := (i % 12 = 3) and arch in ('green','amber');
    grow := (i % 20 = 11) and arch = 'green';
    onb := (i % 17 = 0) and arch = 'green';
    seg := case when public._r(i,'seg') < 0.25 then 'Mid-market' else 'SMB' end;
    base := case when seg = 'SMB' then 4000 + public._r(i,'tpv') * 36000 else 60000 + public._r(i,'tpv') * 340000 end;
    if forced and base < 17000 then base := 17000 + public._r(i,'f') * 20000; end if;
    if grow then base := 5000 + public._r(i,'g') * 8000; seg := 'SMB'; end if;
    base := round(base, -2);
    pl := case when base < 15000 then 'Starter' when base < 100000 then 'Growth' else 'Scale' end;
    t := case arch when 'red' then -0.50 + public._r(i,'t') * 0.15
                   when 'amber' then -0.24 + public._r(i,'t') * 0.12
                   when 'churned' then -0.60 + public._r(i,'t') * 0.20
                   else -0.03 + public._r(i,'t') * 0.18 end;
    if grow then t := 0.22 + public._r(i,'t') * 0.08; end if;
    latest := round(base * (1 + 1.2 * t), -1);
    rev := round(base * 12 * (0.011 + public._r(i,'rev') * 0.005) + case pl when 'Starter' then 0 when 'Growth' then 348 else 1188 end, -1);
    nm := case when s < 3 then stems[s * 5 + ((j * 2 + s) % 5) + 1] || ' ' || places[j + 1]
               else places[j + 1] || ' ' || stems[s * 5 + ((j * 2 + s) % 5) + 1] end;
    cstart := d0 - (180 + floor(public._r(i,'cs') * 1000)::int);
    if onb then cstart := d0 - (15 + floor(public._r(i,'cs') * 35)::int); end if;
    rdate := d0 + 3 + ((i * 37) % 362);
    if onb then rdate := cstart + 365; end if;
    churned := null;
    if arch = 'churned' then churned := d0 - (10 + floor(public._r(i,'ch') * 290)::int); rdate := churned; end if;
    stg := case when arch = 'churned' then 'Churned' when arch = 'red' then 'At risk' when onb then 'Onboarding'
                when cstart > d0 - 400 then 'Adoption' else 'Mature' end;

    insert into public.accounts (workspace_id, name, sector, mcc, segment, country, language, plan, annual_revenue, contract_start, renewal_date, owner_id, stage, churn_reason, churned_on, notes)
    values (demo, nm, sectors[s + 1], mccs[s + 1], seg, countries[c + 1],
      case when c = 0 or (c = 1 and i % 2 = 0) then 'FR' else 'EN' end,
      pl, rev, cstart, rdate, csm[(i % 4) + 1], stg,
      case when arch = 'churned' then reasons[(floor(public._r(i,'why') * 8)::int % 8) + 1] end, churned, '')
    returning id into aid;

    for k in 0..11 loop
      mult := case when k >= 3 then 1 else 1 + t * (0.8 + 0.2 * (2 - k)) end;
      if k >= 6 then mult := mult * (0.94 + public._r(i, 'm' || k) * 0.12); end if;
      insert into public.tpv_monthly (workspace_id, account_id, month, tpv)
      values (demo, aid, (m0 - make_interval(months => k + 1))::date, round(base * mult, -1));
    end loop;

    h := floor(public._r(i,'prod') * 100)::int;
    has_r := false; has_c := false; has_i := false;
    if forced then has_r := true;
    elsif s = 4 then has_c := true; has_i := h < 50;
    elsif s in (3, 5) then
      if i % 25 = 7 then has_r := true; has_c := true;
      else has_i := true; has_r := h < 60; has_c := h >= 40; end if;
    elsif h < 30 and base < 14000 then has_r := true;
    elsif h < 65 then has_r := true; has_c := true;
    elsif h < 80 then has_c := true;
    else has_r := true; has_c := true; has_i := true; end if;
    np := has_r::int + has_c::int + has_i::int;
    if has_r then
      insert into public.account_products (workspace_id, account_id, product, activated_on, active_30d, monthly_tpv)
      values (demo, aid, 'card_reader', cstart, arch <> 'churned', round(latest * case when np = 1 then 1 when has_c and has_i then 0.55 else 0.65 end, -1));
    end if;
    if has_c then
      insert into public.account_products (workspace_id, account_id, product, activated_on, active_30d, monthly_tpv)
      values (demo, aid, 'online_checkout', case when has_r then least(cstart + 60 + floor(public._r(i,'pc') * 200)::int, d0 - 5) else cstart end,
        arch <> 'churned' and not (arch = 'red' and has_r and public._r(i,'ia') < 0.5),
        round(latest * case when np = 1 then 1 when has_r and has_i then 0.30 when has_r then 0.35 else 0.75 end, -1));
    end if;
    if has_i then
      insert into public.account_products (workspace_id, account_id, product, activated_on, active_30d, monthly_tpv)
      values (demo, aid, 'invoicing', case when np > 1 then least(cstart + 90 + floor(public._r(i,'pi') * 200)::int, d0 - 5) else cstart end,
        arch not in ('churned') and not (arch in ('red','amber') and np > 1 and public._r(i,'ii') < 0.4),
        round(latest * case when np = 1 then 1 when np = 3 then 0.15 when has_r then 0.35 else 0.25 end, -1));
    end if;

    hr := public._r(i,'sig');
    lc := case arch when 'red' then d0 - (12 + floor(hr * 40)::int)
                    when 'amber' then d0 - (31 + floor(hr * 20)::int)
                    when 'churned' then churned - 5
                    else d0 - (case when public._r(i,'nc') < 0.1 then 31 + floor(hr * 10)::int else 2 + floor(hr * 26)::int end) end;
    insert into public.signals (account_id, workspace_id, as_of, logins_per_week, last_login, tickets_opened, tickets_escalated, complaints, csat, nps, billing_status, chargeback_rate, last_contact, main_contact_left)
    values (aid, demo, d0,
      case arch when 'red' then round(hr, 1) when 'amber' then round(1 + hr * 2, 1) when 'churned' then 0 else round(3 + hr * 6, 1) end,
      case arch when 'red' then d0 - (31 + floor(public._r(i,'ll') * 25)::int) when 'amber' then d0 - (15 + floor(public._r(i,'ll') * 12)::int)
                when 'churned' then churned - 20 else d0 - floor(public._r(i,'ll') * 6)::int end,
      case arch when 'red' then 4 + floor(hr * 3)::int when 'amber' then 3 + floor(hr * 2)::int when 'churned' then 0
                else case when public._r(i,'tk') > 0.9 then 3 else floor(public._r(i,'tk') * 3)::int end end,
      case arch when 'red' then 2 when 'amber' then 1 else 0 end,
      case arch when 'red' then 2 when 'amber' then case when public._r(i,'cp') < 0.7 then 1 else 0 end else 0 end,
      case arch when 'red' then round(2 + hr * 1.2, 1) when 'amber' then round(3.2 + hr * 0.8, 1) when 'churned' then null else round(4 + hr, 1) end,
      case arch when 'red' then -40 + floor(hr * 40)::int when 'amber' then floor(hr * 30)::int when 'churned' then null else 20 + floor(hr * 60)::int end,
      case when arch = 'red' and public._r(i,'bill') < 0.7 then 'Overdue' when arch = 'amber' and public._r(i,'bill') < 0.12 then 'Overdue' else 'Paid' end,
      case arch when 'red' then round(0.3 + public._r(i,'cb') * 1.5, 2) when 'amber' then round(0.1 + public._r(i,'cb') * 0.8, 2) when 'churned' then 0 else round(public._r(i,'cb') * 0.4, 2) end,
      lc,
      (arch = 'red' and public._r(i,'mc') < 0.25) or (arch = 'amber' and public._r(i,'mc') < 0.08));

    insert into public.contacts (workspace_id, account_id, name, role, email, is_owner, is_decision_maker)
    values (demo, aid, firsts[c * 4 + (i % 4) + 1] || ' ' || lasts[c * 4 + ((i / 4) % 4) + 1],
      case when seg = 'SMB' then roles[1] else roles[2] end, 'contact1@merchant' || (i + 1) || '.example', seg = 'SMB', true);
    if seg = 'Mid-market' or i % 3 = 0 then
      insert into public.contacts (workspace_id, account_id, name, role, email, is_owner, is_decision_maker)
      values (demo, aid, firsts[c * 4 + ((i + 2) % 4) + 1] || ' ' || lasts[c * 4 + ((i / 4 + 1) % 4) + 1],
        roles[3 + (i % 2)], 'contact2@merchant' || (i + 1) || '.example', false, false);
    end if;

    insert into public.activities (workspace_id, account_id, type, occurred_on, summary, outcome, author_id) values
      (demo, aid, 'call', lc,
        case arch when 'red' then 'Call about falling volumes and open tickets' when 'amber' then 'Check-in call on recent support issues' when 'churned' then 'Final call before contract end' else 'Regular check-in call' end,
        case arch when 'red' then 'Merchant is frustrated. Recovery plan to be agreed.' when 'amber' then 'Follow-up needed on open tickets.' when 'churned' then 'Merchant confirmed they are leaving.' else 'All going well. No action needed.' end,
        csm[(i % 4) + 1]),
      (demo, aid, 'email', lc - 21, 'Shared monthly payment summary', 'No reply needed.', csm[(i % 4) + 1]),
      (demo, aid, case when seg = 'Mid-market' then 'qbr' else 'meeting' end, lc - 75,
        case when seg = 'Mid-market' then 'Business review: volumes, fees and roadmap' else 'On-site visit' end,
        'Notes shared with the merchant.', csm[(i % 4) + 1]);

    if arch = 'churned' then
      insert into public.renewal_outcomes (workspace_id, account_id, renewal_date, outcome, previous_revenue, new_revenue, churn_reason, recorded_on, recorded_by)
      values (demo, aid, churned, 'Churned', rev, 0, reasons[(floor(public._r(i,'why') * 8)::int % 8) + 1], churned, csm[(i % 4) + 1]);
    elsif cstart < d0 - 400 and public._r(i,'hist') < 0.45 then
      hr := public._r(i,'ho');
      insert into public.renewal_outcomes (workspace_id, account_id, renewal_date, outcome, previous_revenue, new_revenue, recorded_on, recorded_by)
      values (demo, aid, rdate - 365,
        case when hr < 0.65 then 'Renewed' when hr < 0.87 then 'Expanded' else 'Downgraded' end,
        case when hr < 0.65 then rev when hr < 0.87 then round(rev / 1.18, -1) else round(rev * 1.2, -1) end,
        rev, rdate - 365, csm[(i % 4) + 1]);
    end if;

    if (arch = 'red' and i % 2 = 0) or onb then
      select id into tid from public.playbook_templates where workspace_id = demo and key = case when onb then 'onboarding' else 'at_risk' end;
      insert into public.playbook_runs (workspace_id, account_id, template_id, name, name_fr, started_on, started_by)
      select demo, aid, tid, name, name_fr, case when onb then cstart else d0 - 6 end, csm[(i % 4) + 1]
      from public.playbook_templates where id = tid returning id into rid;
      for step in select * from jsonb_array_elements((select steps from public.playbook_templates where id = tid)) loop
        insert into public.tasks (workspace_id, account_id, run_id, title, title_fr, due_date, owner_id, done_at)
        values (demo, aid, rid, step->>'title', step->>'title_fr',
          (case when onb then cstart else d0 - 6 end) + (step->>'offset')::int, csm[(i % 4) + 1],
          case when (case when onb then cstart else d0 - 6 end) + (step->>'offset')::int < d0 - 3 then now() - interval '3 days' end);
      end loop;
    end if;
  end loop;
end $$;

drop function public._r(int, text);