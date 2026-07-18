-- ============================================================================
-- MR CAPITAL — Migración 3: Row Level Security, vistas públicas y búsqueda
--
-- Principio: la anon key es pública por diseño → TODA la seguridad vive aquí.
-- Ninguna tabla queda sin RLS. El público navega a través de vistas
-- security-definer que exponen SOLO columnas seguras (sin address_private,
-- con coordenadas redondeadas a 3 decimales ≈ 110 m).
-- ============================================================================

alter table public.universities   enable row level security;
alter table public.profiles       enable row level security;
alter table public.properties     enable row level security;
alter table public.property_photos enable row level security;
alter table public.favorites      enable row level security;
alter table public.conversations  enable row level security;
alter table public.messages       enable row level security;
alter table public.contracts      enable row level security;
alter table public.moderation_log enable row level security;

-- moderation_log: cero acceso desde el cliente (solo escribe el trigger
-- SECURITY DEFINER; solo lee el equipo vía dashboard/service_role)
revoke all on public.moderation_log from anon, authenticated;

-- ----------------------------------------------------------------------------
-- UNIVERSITIES: catálogo público de solo lectura
-- ----------------------------------------------------------------------------
create policy "universities_select_public"
  on public.universities for select
  to anon, authenticated
  using (true);

-- ----------------------------------------------------------------------------
-- PROFILES: cada usuario ve y edita solo el suyo.
-- La lectura pública limitada (nombre, rol, avatar) es vía profiles_public.
-- ----------------------------------------------------------------------------
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (id = auth.uid());

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- ----------------------------------------------------------------------------
-- PROPERTIES (tabla base): solo dueño, o estudiante con contrato vigente
-- (accepted / pending_payment / active → así se "revela" la dirección exacta).
-- El público navega por la vista properties_public.
-- ----------------------------------------------------------------------------
create policy "properties_select_own"
  on public.properties for select
  to authenticated
  using (landlord_id = auth.uid());

create policy "properties_select_with_contract"
  on public.properties for select
  to authenticated
  using (exists (
    select 1 from public.contracts c
    where c.property_id = properties.id
      and c.student_id = auth.uid()
      and c.status in ('accepted', 'pending_payment', 'active')
  ));

create policy "properties_insert_landlord"
  on public.properties for insert
  to authenticated
  with check (
    landlord_id = auth.uid()
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'landlord'
    )
  );

create policy "properties_update_own"
  on public.properties for update
  to authenticated
  using (landlord_id = auth.uid())
  with check (landlord_id = auth.uid());

create policy "properties_delete_own"
  on public.properties for delete
  to authenticated
  using (landlord_id = auth.uid());

-- ----------------------------------------------------------------------------
-- PROPERTY_PHOTOS: lectura pública si el inmueble está activo (o si es del
-- dueño, o de un estudiante con contrato vigente); escritura solo del dueño.
--
-- IMPORTANTE: las subconsultas dentro de una política se evalúan bajo el RLS
-- del usuario que consulta. Un `exists (select … from properties)` directo
-- devolvería SIEMPRE false para anon (properties no tiene política SELECT
-- pública), dejando las fotos invisibles. Por eso el chequeo vive en una
-- función SECURITY DEFINER que consulta properties saltando su RLS.
-- ----------------------------------------------------------------------------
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
        or exists (
          select 1 from public.contracts c
          where c.property_id = p.id
            and c.student_id = (select auth.uid())
            and c.status in ('accepted', 'pending_payment', 'active')
        )
      )
  );
$$;

create policy "property_photos_select_public"
  on public.property_photos for select
  to anon, authenticated
  using (public.property_photos_visible(property_id));

create policy "property_photos_insert_owner"
  on public.property_photos for insert
  to authenticated
  with check (exists (
    select 1 from public.properties p
    where p.id = property_photos.property_id and p.landlord_id = auth.uid()
  ));

create policy "property_photos_update_owner"
  on public.property_photos for update
  to authenticated
  using (exists (
    select 1 from public.properties p
    where p.id = property_photos.property_id and p.landlord_id = auth.uid()
  ));

create policy "property_photos_delete_owner"
  on public.property_photos for delete
  to authenticated
  using (exists (
    select 1 from public.properties p
    where p.id = property_photos.property_id and p.landlord_id = auth.uid()
  ));

-- ----------------------------------------------------------------------------
-- FAVORITES: solo el estudiante dueño
-- ----------------------------------------------------------------------------
create policy "favorites_select_own"
  on public.favorites for select
  to authenticated
  using (student_id = auth.uid());

create policy "favorites_insert_own"
  on public.favorites for insert
  to authenticated
  with check (
    student_id = auth.uid()
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'student'
    )
  );

create policy "favorites_delete_own"
  on public.favorites for delete
  to authenticated
  using (student_id = auth.uid());

-- ----------------------------------------------------------------------------
-- CONVERSATIONS: solo los dos participantes; crea el estudiante
-- (landlord_id lo fija el trigger). Los usuarios solo pueden cambiar status
-- (las demás columnas las congela el trigger conversations_freeze_columns).
-- ----------------------------------------------------------------------------
create policy "conversations_select_participants"
  on public.conversations for select
  to authenticated
  using (auth.uid() in (student_id, landlord_id));

create policy "conversations_insert_student"
  on public.conversations for insert
  to authenticated
  with check (
    student_id = auth.uid()
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'student'
    )
  );

create policy "conversations_update_participants"
  on public.conversations for update
  to authenticated
  using (auth.uid() in (student_id, landlord_id))
  with check (auth.uid() in (student_id, landlord_id));

-- ----------------------------------------------------------------------------
-- MESSAGES: solo participantes; sin UPDATE ni DELETE (no existen políticas).
-- El filtro anti-fuga corre en el trigger BEFORE INSERT.
-- ----------------------------------------------------------------------------
create policy "messages_select_participants"
  on public.messages for select
  to authenticated
  using (exists (
    select 1 from public.conversations c
    where c.id = messages.conversation_id
      and auth.uid() in (c.student_id, c.landlord_id)
  ));

create policy "messages_insert_sender_participant"
  on public.messages for insert
  to authenticated
  with check (
    sender_id = auth.uid()
    and exists (
      select 1 from public.conversations c
      where c.id = messages.conversation_id
        and auth.uid() in (c.student_id, c.landlord_id)
        and c.status = 'active'
    )
  );

-- ----------------------------------------------------------------------------
-- CONTRACTS: visibles/modificables solo por las partes; propone el arrendador;
-- las transiciones válidas las controla el trigger contracts_before_update.
-- ----------------------------------------------------------------------------
create policy "contracts_select_parties"
  on public.contracts for select
  to authenticated
  using (auth.uid() in (student_id, landlord_id));

create policy "contracts_insert_landlord"
  on public.contracts for insert
  to authenticated
  with check (
    landlord_id = auth.uid()
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'landlord'
    )
  );

create policy "contracts_update_parties"
  on public.contracts for update
  to authenticated
  using (auth.uid() in (student_id, landlord_id))
  with check (auth.uid() in (student_id, landlord_id));

-- ============================================================================
-- VISTAS PÚBLICAS (security_invoker = off → ejecutan como owner y saltan RLS
-- a propósito: exponen únicamente columnas seguras)
-- ============================================================================

create view public.profiles_public
with (security_invoker = off) as
select id, full_name, role, avatar_url
from public.profiles;

grant select on public.profiles_public to anon, authenticated;

create view public.properties_public
with (security_invoker = off) as
select
  p.id,
  p.landlord_id,
  p.title,
  p.description,
  p.property_type,
  p.price_cop,
  p.deposit_cop,
  p.locality,
  p.neighborhood,
  round(p.lat::numeric, 3)::double precision as lat_approx,
  round(p.lng::numeric, 3)::double precision as lng_approx,
  p.amenities,
  p.rules,
  p.services_included,
  p.available_from,
  p.created_at
from public.properties p
where p.status = 'active';

grant select on public.properties_public to anon, authenticated;

-- ============================================================================
-- BÚSQUEDA: RPC con filtros combinables + radio a universidad.
-- SECURITY DEFINER. Privacidad: TODO cálculo de distancia (filtro y columna
-- distance_km) usa las coordenadas YA REDONDEADAS a 3 decimales, la distancia
-- se redondea a 0.1 km y el radio se acota en SQL. Si se usara el punto
-- exacto, un atacante podría trilaterar la ubicación real llamando al RPC
-- con varias universidades y radios en búsqueda binaria (la anon key es
-- pública): la distancia precisa sería un canal lateral que anularía el blur.
-- ============================================================================
create or replace function public.search_properties(
  p_min_price      integer default null,
  p_max_price      integer default null,
  p_localities     text[] default null,
  p_types          public.property_type[] default null,
  p_university_id  uuid default null,
  p_radius_km      double precision default 3.0,
  p_available_before date default null,
  p_amenities      text[] default null
)
returns table (
  id uuid,
  landlord_id uuid,
  title text,
  description text,
  property_type public.property_type,
  price_cop integer,
  deposit_cop integer,
  locality text,
  neighborhood text,
  lat_approx double precision,
  lng_approx double precision,
  amenities jsonb,
  rules jsonb,
  services_included jsonb,
  available_from date,
  created_at timestamptz,
  distance_km double precision
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id,
    p.landlord_id,
    p.title,
    p.description,
    p.property_type,
    p.price_cop,
    p.deposit_cop,
    p.locality,
    p.neighborhood,
    round(p.lat::numeric, 3)::double precision,
    round(p.lng::numeric, 3)::double precision,
    p.amenities,
    p.rules,
    p.services_included,
    p.available_from,
    p.created_at,
    case when u.id is not null
      then round(public.haversine_km(
        round(p.lat::numeric, 3)::double precision,
        round(p.lng::numeric, 3)::double precision,
        u.lat, u.lng
      )::numeric, 1)::double precision
    end as distance_km
  from public.properties p
  left join public.universities u on u.id = p_university_id
  where p.status = 'active'
    and (p_min_price  is null or p.price_cop >= p_min_price)
    and (p_max_price  is null or p.price_cop <= p_max_price)
    and (p_localities is null or p.locality = any (p_localities))
    and (p_types      is null or p.property_type = any (p_types))
    and (p_available_before is null or p.available_from <= p_available_before)
    and (p_amenities  is null or p.amenities ?& p_amenities)
    and (
      p_university_id is null
      or public.haversine_km(
           round(p.lat::numeric, 3)::double precision,
           round(p.lng::numeric, 3)::double precision,
           u.lat, u.lng
         ) <= least(greatest(coalesce(p_radius_km, 3), 0.5), 15)
    )
  order by distance_km asc nulls last, p.created_at desc;
$$;

grant execute on function public.search_properties to anon, authenticated;
