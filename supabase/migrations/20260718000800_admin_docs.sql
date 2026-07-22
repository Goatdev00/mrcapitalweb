-- ============================================================================
-- MR CAPITAL — Migración 8: documentos internos de admin (admin_docs)
--
-- Almacena contenido solo para el equipo (p. ej. el plan de marketing) fuera
-- del bundle y del repositorio público: solo un admin autenticado puede leerlo
-- (RLS con is_admin()). La escritura ocurre únicamente vía SQL Editor /
-- service_role (no hay política de INSERT/UPDATE para el cliente).
-- ============================================================================
create table if not exists public.admin_docs (
  key        text primary key,
  html       text not null,
  updated_at timestamptz not null default now()
);

alter table public.admin_docs enable row level security;

drop policy if exists "admin_docs_select_admin" on public.admin_docs;
create policy "admin_docs_select_admin"
  on public.admin_docs for select
  to authenticated
  using (public.is_admin());
