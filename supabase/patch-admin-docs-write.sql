-- ============================================================================
-- MR CAPITAL — Permitir gestionar planes de marketing desde la web
-- Ejecutar UNA vez en el Dashboard > SQL Editor.
--
-- Agrega políticas RLS para que un admin autenticado pueda crear / reemplazar /
-- eliminar filas de admin_docs (los planes por mes) desde el botón "+" del panel
-- de Marketing. Los no-admins siguen sin poder leer ni escribir (is_admin()).
-- Idempotente: se puede re-ejecutar sin problema.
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
