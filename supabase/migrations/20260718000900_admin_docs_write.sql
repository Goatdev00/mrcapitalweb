-- ============================================================================
-- MR CAPITAL — Migración 9: escritura de admin_docs desde el panel de admin
--
-- Habilita que un admin autenticado cree / reemplace / elimine documentos
-- internos (p. ej. los planes de marketing por mes) directamente desde la web,
-- sin usar el SQL Editor. La lectura ya la otorgaba admin_docs_select_admin
-- (migración 8). Todo sigue cerrado para no-admins vía RLS (is_admin()).
-- ============================================================================

drop policy if exists "admin_docs_insert_admin" on public.admin_docs;
create policy "admin_docs_insert_admin"
  on public.admin_docs for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "admin_docs_update_admin" on public.admin_docs;
create policy "admin_docs_update_admin"
  on public.admin_docs for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admin_docs_delete_admin" on public.admin_docs;
create policy "admin_docs_delete_admin"
  on public.admin_docs for delete
  to authenticated
  using (public.is_admin());
