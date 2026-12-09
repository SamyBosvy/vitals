drop policy "Anyone can read workspaces" on public.workspaces;
create policy "Visitors read the demo workspace" on public.workspaces for select to anon
  using (id = '00000000-0000-0000-0000-0000000000de');
create policy "Members read their workspace" on public.workspaces for select to authenticated
  using (id = '00000000-0000-0000-0000-0000000000de' or public.is_member(auth.uid()));