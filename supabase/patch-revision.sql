-- ============================================================================
-- MR CAPITAL — Migración 7: revisión de publicaciones + campos privados + admin
--
-- · Nuevo estado 'in_review': las publicaciones nuevas pasan por revisión del
--   equipo antes de activarse (un trigger impide que un arrendador active
--   directamente una publicación nueva).
-- · Campos privados del inmueble (solo dueño/admin): # de apartamento/detalles
--   exactos y celular de contacto. Nunca se exponen en properties_public.
-- · Servicio "otros" con texto libre (services_other) + nota de revisión.
-- · Concepto de admin (profiles.is_admin) para el panel de revisión interno.
--
-- Idempotente: seguro de re-ejecutar. En una base existente, correr este
-- archivo (o supabase/patch-revision.sql, que es idéntico) en el SQL Editor.
-- ============================================================================

-- El cuerpo de las funciones se valida sin exigir que el nuevo valor de enum
-- esté commiteado (además usamos ::text donde aparece 'in_review').
set check_function_bodies = off;

-- ── Enum: nuevo estado ──────────────────────────────────────────────────────
alter type public.property_status add value if not exists 'in_review';

-- ── profiles: bandera de administrador (solo la asigna el equipo) ───────────
alter table public.profiles add column if not exists is_admin boolean not null default false;

-- ── properties: campos privados + servicio otros + nota de revisión ─────────
alter table public.properties add column if not exists unit_details text;   -- # apto, torre, interior (privado)
alter table public.properties add column if not exists contact_phone text;  -- celular del arrendador (privado)
alter table public.properties add column if not exists services_other text; -- descripción del servicio "otros"
alter table public.properties add column if not exists review_note text;    -- feedback del equipo al rechazar

-- ── Helper: ¿el usuario es admin? (SECURITY DEFINER: salta el RLS de profiles) ──
create or replace function public.is_admin(p_uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select is_admin from public.profiles where id = p_uid), false);
$$;

-- ── is_admin NO puede modificarse desde el cliente (evita escalar privilegios).
--    Solo el equipo, vía SQL Editor / service_role (donde auth.role() no es
--    'authenticated'/'anon'), puede asignarlo. ──────────────────────────────
create or replace function public.profiles_protect_role()
returns trigger
language plpgsql
as $$
begin
  if old.role is not null and new.role is distinct from old.role then
    raise exception 'El rol de la cuenta no puede modificarse una vez asignado';
  end if;
  if new.is_admin is distinct from old.is_admin
     and coalesce((select auth.role()), '') in ('authenticated', 'anon') then
    raise exception 'is_admin solo lo asigna el equipo de MR CAPITAL';
  end if;
  return new;
end;
$$;

-- ── Fotos de inmuebles en revisión visibles para el admin ───────────────────
create or replace function public.property_photos_visible(p_property_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.properties p
    where p.id = p_property_id
      and (
        p.status = 'active'
        or p.landlord_id = (select auth.uid())
        or public.is_admin()
        or exists (
          select 1 from public.contracts c
          where c.property_id = p.id
            and c.student_id = (select auth.uid())
            and c.status in ('accepted', 'pending_payment', 'active')
        )
      )
  );
$$;

-- ── RLS: el admin lee y modera cualquier inmueble ───────────────────────────
drop policy if exists "properties_select_admin" on public.properties;
create policy "properties_select_admin"
  on public.properties for select
  to authenticated
  using (public.is_admin());

drop policy if exists "properties_update_admin" on public.properties;
create policy "properties_update_admin"
  on public.properties for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ── Las publicaciones NUEVAS deben ser aprobadas antes de activarse ─────────
--    (draft/in_review → active solo lo hace un admin; pausar/reactivar un
--    inmueble YA aprobado sigue libre para el arrendador). ──────────────────
create or replace function public.properties_status_guard()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'active'
     and old.status::text in ('draft', 'in_review')
     and not public.is_admin(auth.uid()) then
    raise exception 'Las publicaciones nuevas deben ser aprobadas por MR CAPITAL antes de activarse';
  end if;
  return new;
end;
$$;

drop trigger if exists properties_status_guard on public.properties;
create trigger properties_status_guard
  before update on public.properties
  for each row execute function public.properties_status_guard();

-- ============================================================================
-- ASIGNAR ADMIN (edita el correo y ejecuta esta línea en el SQL Editor):
--
--   update public.profiles p set is_admin = true
--   from auth.users u where u.id = p.id and u.email = 'TU-CORREO@ejemplo.com';
-- ============================================================================
