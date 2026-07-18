-- ============================================================================
-- MR CAPITAL — Migración 1: Enums, tablas e índices
-- Marketplace de arriendo de vivienda para estudiantes universitarios (Bogotá)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- ENUMS
-- ----------------------------------------------------------------------------
create type public.user_role as enum ('landlord', 'student');

create type public.property_type as enum ('habitacion', 'apartaestudio', 'apartamento');

create type public.property_status as enum ('draft', 'active', 'paused', 'rented');

create type public.conversation_status as enum ('active', 'archived');

-- 'pending_payment' queda listo para la integración de pagos (Wompi/Mercado Pago)
create type public.contract_status as enum (
  'proposed', 'accepted', 'rejected', 'pending_payment', 'active', 'completed', 'cancelled'
);

-- ----------------------------------------------------------------------------
-- UNIVERSITIES (catálogo, se llena con seed.sql)
-- ----------------------------------------------------------------------------
create table public.universities (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  short_name text not null,
  lat        double precision not null check (lat between -5 and 15),
  lng        double precision not null check (lng between -85 and -60),
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- PROFILES
-- role es NULL hasta completar el onboarding (obligatorio con Google OAuth,
-- donde no hay metadata en el registro). Una vez asignado, un trigger lo
-- vuelve inmutable.
-- ----------------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  role          public.user_role,
  full_name     text not null default '',
  avatar_url    text,
  university_id uuid references public.universities (id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- PROPERTIES
-- address_private y lat/lng exactos NUNCA se exponen públicamente:
-- el público consume la vista properties_public (coords redondeadas a 3
-- decimales ≈ 110 m). La fila base solo es visible para el dueño o para un
-- estudiante con contrato accepted/pending_payment/active.
-- ----------------------------------------------------------------------------
create table public.properties (
  id                uuid primary key default gen_random_uuid(),
  landlord_id       uuid not null references public.profiles (id) on delete cascade,
  title             text not null check (char_length(title) between 10 and 120),
  description       text not null check (char_length(description) between 30 and 5000),
  property_type     public.property_type not null,
  price_cop         integer not null check (price_cop between 100000 and 20000000),
  deposit_cop       integer check (deposit_cop >= 0),
  locality          text not null check (locality in (
    'Usaquén','Chapinero','Santa Fe','San Cristóbal','Usme','Tunjuelito','Bosa',
    'Kennedy','Fontibón','Engativá','Suba','Barrios Unidos','Teusaquillo',
    'Los Mártires','Antonio Nariño','Puente Aranda','La Candelaria',
    'Rafael Uribe Uribe','Ciudad Bolívar','Sumapaz'
  )),
  neighborhood      text not null,
  address_private   text not null,
  lat               double precision not null check (lat between -5 and 15),
  lng               double precision not null check (lng between -85 and -60),
  amenities         jsonb not null default '[]'::jsonb,
  rules             jsonb not null default '[]'::jsonb,
  services_included jsonb not null default '[]'::jsonb,
  available_from    date not null default current_date,
  status            public.property_status not null default 'draft',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index properties_status_idx        on public.properties (status);
create index properties_landlord_idx      on public.properties (landlord_id);
create index properties_locality_idx      on public.properties (locality) where status = 'active';
create index properties_price_idx         on public.properties (price_cop) where status = 'active';
create index properties_type_idx          on public.properties (property_type) where status = 'active';

-- ----------------------------------------------------------------------------
-- PROPERTY_PHOTOS (metadatos; los archivos viven en Storage: property-photos)
-- Convención de ruta en el bucket: <property_id>/<uuid>.webp
-- ----------------------------------------------------------------------------
create table public.property_photos (
  id           uuid primary key default gen_random_uuid(),
  property_id  uuid not null references public.properties (id) on delete cascade,
  storage_path text not null unique,
  position     integer not null default 0 check (position >= 0),
  created_at   timestamptz not null default now()
);

create index property_photos_property_idx on public.property_photos (property_id, position);

-- ----------------------------------------------------------------------------
-- FAVORITES
-- ----------------------------------------------------------------------------
create table public.favorites (
  student_id  uuid not null references public.profiles (id) on delete cascade,
  property_id uuid not null references public.properties (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (student_id, property_id)
);

-- ----------------------------------------------------------------------------
-- CONVERSATIONS
-- landlord_id se copia desde la propiedad vía trigger (el cliente no lo envía).
-- last_message_at ordena la bandeja de entrada.
-- ----------------------------------------------------------------------------
create table public.conversations (
  id              uuid primary key default gen_random_uuid(),
  property_id     uuid not null references public.properties (id) on delete cascade,
  student_id      uuid not null references public.profiles (id) on delete cascade,
  landlord_id     uuid not null references public.profiles (id) on delete cascade,
  status          public.conversation_status not null default 'active',
  last_message_at timestamptz,
  created_at      timestamptz not null default now(),
  unique (property_id, student_id),
  check (student_id <> landlord_id)
);

create index conversations_student_idx  on public.conversations (student_id, last_message_at desc);
create index conversations_landlord_idx on public.conversations (landlord_id, last_message_at desc);
create index conversations_property_idx on public.conversations (property_id);

-- ----------------------------------------------------------------------------
-- MESSAGES
-- Sin UPDATE ni DELETE para usuarios (no hay políticas RLS para ello).
-- flagged/flag_reason quedan reservados para un nivel de "sospecha leve"
-- (entregado pero marcado); el bloqueo duro ocurre en el trigger anti-fuga,
-- que NO inserta el mensaje y lo registra en moderation_log.
-- ----------------------------------------------------------------------------
create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id       uuid not null references public.profiles (id) on delete cascade,
  content         text not null check (btrim(content) <> '' and char_length(content) <= 2000),
  flagged         boolean not null default false,
  flag_reason     text,
  created_at      timestamptz not null default now()
);

create index messages_conversation_idx on public.messages (conversation_id, created_at);

-- ----------------------------------------------------------------------------
-- CONTRACTS
-- Comisión de la plataforma como columna generada:
--   6 meses  → 0.5 × canon mensual
--   12 meses → 1.0 × canon mensual
-- ----------------------------------------------------------------------------
create table public.contracts (
  id               uuid primary key default gen_random_uuid(),
  property_id      uuid not null references public.properties (id),
  landlord_id      uuid not null references public.profiles (id),
  student_id       uuid not null references public.profiles (id),
  conversation_id  uuid not null references public.conversations (id),
  monthly_rent_cop integer not null check (monthly_rent_cop between 100000 and 20000000),
  duration_months  smallint not null check (duration_months in (6, 12)),
  start_date       date not null,
  status           public.contract_status not null default 'proposed',
  commission_cop   integer generated always as (
    case when duration_months = 6
      then round(monthly_rent_cop::numeric / 2)::integer
      else monthly_rent_cop
    end
  ) stored,
  responded_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index contracts_student_idx  on public.contracts (student_id);
create index contracts_landlord_idx on public.contracts (landlord_id);
create index contracts_property_idx on public.contracts (property_id);

-- Máximo un contrato "abierto" por conversación
create unique index contracts_one_open_per_conversation
  on public.contracts (conversation_id)
  where status in ('proposed', 'accepted', 'pending_payment', 'active');

-- ----------------------------------------------------------------------------
-- MODERATION_LOG
-- Registro de mensajes bloqueados por el filtro anti-desintermediación.
-- Sin acceso alguno desde el cliente (RLS habilitado, cero políticas).
-- Solo escribe el trigger SECURITY DEFINER del filtro.
-- ----------------------------------------------------------------------------
create table public.moderation_log (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles (id) on delete cascade,
  conversation_id   uuid references public.conversations (id) on delete set null,
  original_content  text not null,
  detected_patterns text[] not null,
  created_at        timestamptz not null default now()
);

create index moderation_log_user_idx on public.moderation_log (user_id, created_at desc);
