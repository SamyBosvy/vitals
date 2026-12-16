-- Multi-location merchants: a location points to its group (parent) account.
alter table public.accounts add column if not exists parent_id uuid references public.accounts(id) on delete set null;
alter table public.accounts drop constraint if exists accounts_parent_not_self;
alter table public.accounts add constraint accounts_parent_not_self check (parent_id is null or parent_id <> id);
create index if not exists accounts_parent_idx on public.accounts (parent_id) where parent_id is not null;
