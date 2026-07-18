-- ============================================================================
-- MR CAPITAL — SETUP COMPLETO (Dashboard > SQL Editor)
-- schema + funciones/triggers + RLS + realtime + chat + revisión/admin + seed.
-- Storage aparte en setup-storage.sql.
-- ============================================================================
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


-- ============================================================================
-- MR CAPITAL — Migración 2: Funciones y triggers
--   · utilidades (updated_at, haversine)
--   · creación automática de perfil al registrarse
--   · inmutabilidad del rol
--   · integridad de conversaciones y contratos (máquina de estados)
--   · FILTRO ANTI-DESINTERMEDIACIÓN (detección + bloqueo + moderation_log)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- updated_at genérico
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger properties_set_updated_at
  before update on public.properties
  for each row execute function public.set_updated_at();

create trigger contracts_set_updated_at
  before update on public.contracts
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Distancia haversine en km (sin extensiones: PostGIS/earthdistance innecesarios
-- para un radio de búsqueda universidad↔inmueble)
-- ----------------------------------------------------------------------------
create or replace function public.haversine_km(
  lat1 double precision, lng1 double precision,
  lat2 double precision, lng2 double precision
)
returns double precision
language sql
immutable
parallel safe
as $$
  select 6371.0 * 2 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  ));
$$;

-- ----------------------------------------------------------------------------
-- Perfil automático al registrarse (email/password u OAuth).
-- Con email/password el frontend envía role/full_name en options.data;
-- con Google OAuth role queda NULL y el onboarding lo completa.
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.user_role;
begin
  v_role := case new.raw_user_meta_data ->> 'role'
    when 'landlord' then 'landlord'::public.user_role
    when 'student'  then 'student'::public.user_role
    else null
  end;

  insert into public.profiles (id, role, full_name, avatar_url)
  values (
    new.id,
    v_role,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- El rol se asigna una sola vez (en onboarding) y nunca cambia
-- ----------------------------------------------------------------------------
create or replace function public.profiles_protect_role()
returns trigger
language plpgsql
as $$
begin
  if old.role is not null and new.role is distinct from old.role then
    raise exception 'El rol de la cuenta no puede modificarse una vez asignado';
  end if;
  return new;
end;
$$;

create trigger profiles_protect_role
  before update on public.profiles
  for each row execute function public.profiles_protect_role();

-- ----------------------------------------------------------------------------
-- CONVERSATIONS: al crear, copiar landlord_id desde la propiedad y validar
-- que la propiedad esté activa. SECURITY DEFINER porque el estudiante no
-- puede leer la fila base de properties.
-- ----------------------------------------------------------------------------
create or replace function public.conversations_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_landlord uuid;
  v_status   public.property_status;
begin
  select p.landlord_id, p.status into v_landlord, v_status
  from public.properties p
  where p.id = new.property_id;

  if v_landlord is null then
    raise exception 'El inmueble no existe';
  end if;
  if v_status <> 'active' then
    raise exception 'El inmueble no está disponible para iniciar conversaciones';
  end if;
  if new.student_id = v_landlord then
    raise exception 'No puedes iniciar una conversación sobre tu propio inmueble';
  end if;

  new.landlord_id := v_landlord;
  return new;
end;
$$;

create trigger conversations_before_insert
  before insert on public.conversations
  for each row execute function public.conversations_before_insert();

-- Las partes y la propiedad de una conversación son inmutables (solo cambia status)
create or replace function public.conversations_freeze_columns()
returns trigger
language plpgsql
as $$
begin
  if new.property_id  is distinct from old.property_id
  or new.student_id   is distinct from old.student_id
  or new.landlord_id  is distinct from old.landlord_id then
    raise exception 'Los participantes y el inmueble de una conversación no pueden cambiar';
  end if;
  return new;
end;
$$;

create trigger conversations_freeze_columns
  before update on public.conversations
  for each row execute function public.conversations_freeze_columns();

-- ============================================================================
-- FILTRO ANTI-DESINTERMEDIACIÓN
-- ============================================================================

-- Normaliza para detección: minúsculas y sin tildes/diéresis (sin depender
-- de la extensión unaccent)
create or replace function public.normalize_for_detection(p_text text)
returns text
language sql
immutable
parallel safe
as $$
  -- Folding simétrico con el detector TS (src/features/chat/anti-leak/detector.ts):
  -- se eliminan invisibles/formato, se unifican espacios Unicode a ASCII, se
  -- normalizan guiones tipográficos y punto medio (que ya están en la clase de
  -- separadores) y se convierten dígitos fullwidth a ASCII, antes de bajar a
  -- minúsculas y quitar tildes. Sin esto, un teléfono con caracteres de ancho
  -- cero o dígitos fullwidth evadiría la detección de forma invisible.
  select lower(translate(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(
            coalesce(p_text, ''),
            E'[\u200B\u200C\u200D\u200E\u200F\u202A-\u202E\u2060-\u2064\uFEFF\u00AD]', '', 'g'
          ),
          E'[\u00A0\u2000-\u200A\u202F\u205F\u3000]', ' ', 'g'
        ),
        E'[\u2010-\u2015\u2212\u2043]', '-', 'g'
      ),
      E'[\u00B7\u2022\u2027\u2219]', '.', 'g'
    ),
    '０１２３４５６７８９ÁÀÂÄáàâäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÖóòôöÚÙÛÜúùûüÑñ',
    '0123456789AAAAaaaaEEEEeeeeIIIIiiiiOOOOooooUUUUuuuuNn'
  ));
$$;

-- ----------------------------------------------------------------------------
-- detect_contact_leak(texto) → text[] de patrones detectados ('{}' si es limpio)
--
-- Detecta: celulares colombianos en cualquier formato (espacios/puntos/guiones/
-- paréntesis/# entre dígitos, letra o como cero, prefijo +57), fijos 60X,
-- números escritos en palabras ("tres cero uno..."), correos (incluidas
-- evasiones "arroba"/"punto"), URLs y dominios, redes sociales y handles,
-- y frases de contacto ("escríbeme al", "mi número", "pásame tu celular").
--
-- Falsos positivos evitados: precios ("1.200.000"), direcciones
-- ("calle 45 # 13-20"), "piso 3", áreas, fechas.
-- La implementación TS del cliente (src/features/chat/anti-leak/detector.ts)
-- será espejo 1:1 de esta lógica, con la misma batería de tests.
-- ----------------------------------------------------------------------------
create or replace function public.detect_contact_leak(p_content text)
returns text[]
language plpgsql
immutable
parallel safe
as $$
declare
  v       text := public.normalize_for_detection(coalesce(p_content, ''));
  v_num   text;
  v_words text;
  hits    text[] := '{}';
  n_digit_words integer;
  -- Números compuestos en español (espejo de detector.ts)
  tens_words   text[] := array['veinte','treinta','cuarenta','cincuenta','sesenta','setenta','ochenta','noventa'];
  tens_digits  text[] := array['2','3','4','5','6','7','8','9'];
  unit_words   text[] := array['un','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve'];
  unit_digits  text[] := array['1','1','2','3','4','5','6','7','8','9'];
  teens_words  text[] := array['diez','once','doce','trece','catorce','quince','dieciseis','diecisiete','dieciocho','diecinueve'];
  teens_digits text[] := array['10','11','12','13','14','15','16','17','18','19'];
begin
  -- ── 1. Correo electrónico ──────────────────────────────────────────────
  if v ~ '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}' then
    hits := array_append(hits, 'email');
  end if;

  -- Evasión: "juan (arroba) gmail (punto) com", "juan arroba gmail punto com"
  if v ~ '[a-z0-9._-]+\s*[\(\[]?\s*(arroba|@)\s*[\)\]]?\s*[a-z0-9-]+\s*[\(\[]?\s*(punto|dot|\.)\s*[\)\]]?\s*[a-z]{2,}' then
    hits := array_append(hits, 'email_ofuscado');
  end if;

  -- ── 2. URLs y dominios ─────────────────────────────────────────────────
  if v ~ '(https?://|www\.)' then
    hits := array_append(hits, 'url');
  end if;

  -- dominio.tld directo (wa.me, t.me, bit.ly, cualquierpagina.com, .co, …)
  if v ~ '(^|[^a-z0-9.])[a-z0-9][a-z0-9-]*\.(com|co|net|org|io|me|ly|app|link|site|info|xyz|online|store|club|gg|tv|es|mx|dev|page|pro|tech|blog|shop|live|chat|social)($|[^a-z])' then
    hits := array_append(hits, 'dominio');
  end if;

  -- Evasión: "mipagina punto com"
  if v ~ '[a-z0-9-]{2,}\s+(punto|dot)\s+(com|co|net|org|me|ly|app)($|[^a-z])' then
    hits := array_append(hits, 'dominio_ofuscado');
  end if;

  -- ── 3. Teléfonos numéricos ─────────────────────────────────────────────
  -- a) la letra "o" entre dígitos cuenta como cero: "3o1 555..." → "301 555..."
  v_num := regexp_replace(v, '(\d)\s*o\s*(?=\d)', '\10', 'g');
  -- b) colapsar separadores entre dígitos: "3 0 1-5.5(5) 44#33" → "3015554433"
  --    (se incluye # a propósito; una dirección "calle 45 # 13-20" colapsa a
  --    "451320", 6 dígitos, que no cumple ningún patrón de teléfono)
  v_num := regexp_replace(v_num, '(\d)[\s.,;:\-_*/\\#()\[\]]+(?=\d)', '\1', 'g');

  -- Celular colombiano: 3XXXXXXXXX (10 dígitos), con o sin +57/57
  if v_num ~ '(^|[^0-9])(\+?57)?3[0-9]{9}([^0-9]|$)' then
    hits := array_append(hits, 'telefono');
  end if;

  -- Fijo colombiano (nueva numeración): 60X + 7 dígitos
  if v_num ~ '(^|[^0-9])(\+?57)?60[1-9][0-9]{7}([^0-9]|$)' then
    hits := array_append(hits, 'telefono_fijo');
  end if;

  -- ── 4. Números escritos en palabras ────────────────────────────────────
  -- "tres cero uno cinco cinco cinco..." (también mezclado con dígitos)
  v_words := v;

  -- Compuestos PRIMERO (los más largos), espejo de detector.ts: un teléfono
  -- dictado por pares ("... cuarenta y cuatro treinta y tres") debe
  -- reconstruirse igual que uno dígito a dígito. No cuentan para el umbral
  -- de numero_en_palabras ("quince días" es lenguaje normal).
  for i in 1..array_length(tens_words, 1) loop
    for j in 1..array_length(unit_words, 1) loop
      v_words := regexp_replace(v_words,
        '(^|[^a-z])' || tens_words[i] || '\s+y\s+' || unit_words[j] || '(?=$|[^a-z])',
        '\1' || tens_digits[i] || unit_digits[j], 'g');
    end loop;
  end loop;
  for j in 1..array_length(unit_words, 1) loop
    v_words := regexp_replace(v_words,
      '(^|[^a-z])veinti' || unit_words[j] || '(?=$|[^a-z])',
      '\1' || '2' || unit_digits[j], 'g');
  end loop;
  for i in 1..array_length(teens_words, 1) loop
    v_words := regexp_replace(v_words,
      '(^|[^a-z])' || teens_words[i] || '(?=$|[^a-z])',
      '\1' || teens_digits[i], 'g');
  end loop;
  for i in 1..array_length(tens_words, 1) loop
    v_words := regexp_replace(v_words,
      '(^|[^a-z])' || tens_words[i] || '(?=$|[^a-z])',
      '\1' || tens_digits[i] || '0', 'g');
  end loop;

  v_words := regexp_replace(v_words, '(^|[^a-z])cero',   '\10', 'g');
  v_words := regexp_replace(v_words, '(^|[^a-z])uno',    '\11', 'g');
  v_words := regexp_replace(v_words, '(^|[^a-z])dos',    '\12', 'g');
  v_words := regexp_replace(v_words, '(^|[^a-z])tres',   '\13', 'g');
  v_words := regexp_replace(v_words, '(^|[^a-z])cuatro', '\14', 'g');
  v_words := regexp_replace(v_words, '(^|[^a-z])cinco',  '\15', 'g');
  v_words := regexp_replace(v_words, '(^|[^a-z])seis',   '\16', 'g');
  v_words := regexp_replace(v_words, '(^|[^a-z])siete',  '\17', 'g');
  v_words := regexp_replace(v_words, '(^|[^a-z])ocho',   '\18', 'g');
  v_words := regexp_replace(v_words, '(^|[^a-z])nueve',  '\19', 'g');
  -- Inglés (público estudiantil con extranjeros)
  v_words := regexp_replace(v_words, '(^|[^a-z])zero',   '\10', 'g');
  v_words := regexp_replace(v_words, '(^|[^a-z])one',    '\11', 'g');
  v_words := regexp_replace(v_words, '(^|[^a-z])two',    '\12', 'g');
  v_words := regexp_replace(v_words, '(^|[^a-z])three',  '\13', 'g');
  v_words := regexp_replace(v_words, '(^|[^a-z])four',   '\14', 'g');
  v_words := regexp_replace(v_words, '(^|[^a-z])five',   '\15', 'g');
  v_words := regexp_replace(v_words, '(^|[^a-z])six',    '\16', 'g');
  v_words := regexp_replace(v_words, '(^|[^a-z])seven',  '\17', 'g');
  v_words := regexp_replace(v_words, '(^|[^a-z])eight',  '\18', 'g');
  v_words := regexp_replace(v_words, '(^|[^a-z])nine',   '\19', 'g');
  v_words := regexp_replace(v_words, '(\d)\s*o\s*(?=\d)', '\10', 'g');
  v_words := regexp_replace(v_words, '(\d)[\s.,;:\-_*/\\#()\[\]]+(?=\d)', '\1', 'g');

  if v_words ~ '(^|[^0-9])(\+?57)?3[0-9]{9}([^0-9]|$)'
  or v_words ~ '(^|[^0-9])(\+?57)?60[1-9][0-9]{7}([^0-9]|$)' then
    hits := array_append(hits, 'telefono_en_palabras');
  end if;

  -- 7 o más palabras-dígito en un mismo mensaje = dictado de número.
  -- El límite derecho es un lookahead (no consume) para que palabras
  -- adyacentes ("cinco cinco cinco...") cuenten todas.
  select count(*) into n_digit_words
  from regexp_matches(v, '(^|[^a-z])(cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|zero|one|two|three|four|five|six|seven|eight|nine)(?=$|[^a-z])', 'g');
  if n_digit_words >= 7 then
    hits := array_append(hits, 'numero_en_palabras');
  end if;

  -- ── 5. Redes sociales y mensajería ─────────────────────────────────────
  if v ~ '(^|[^a-z])(whatsapp|whats|wasap|guasap|wpp|wsp|telegram|instagram|insta|ig|facebook|face|fb|tiktok|messenger|snapchat|discord|signal|twitter)($|[^a-z])' then
    hits := array_append(hits, 'red_social');
  end if;

  -- Handles: @usuario (los correos ya se detectaron arriba)
  if v ~ '(^|[^a-z0-9._%+-])@[a-z0-9_.]{3,}' then
    hits := array_append(hits, 'handle');
  end if;

  -- ── 6. Frases de intención de contacto ─────────────────────────────────
  -- Verbos de llamada solos ya implican teléfono ("llámame"); los de
  -- escritura solo con continuación sospechosa ("escríbeme al…", "…por
  -- fuera"), para no bloquear "escríbeme aquí si te interesa".
  if v ~ '(^|[^a-z])(llamame|llameme|marcame|marqueme|timbrame)($|[^a-z])'
  or v ~ '(^|[^a-z])(escribeme|escribame|contactame|contacteme)\s+(al|a el|por fuera|afuera|directo|directamente)($|[^a-z])' then
    hits := array_append(hits, 'frase_contacto');
  end if;

  -- "mi número", "tu celular", "su correo", … Solo posesivos: "el número"
  -- puede ser legítimo ("el número de habitaciones").
  if v ~ '(^|[^a-z])(mi|tu|su)\s+(numero|num|celular|cel|telefono|tel|correo|email|mail|contacto)($|[^a-z])' then
    hits := array_append(hits, 'frase_contacto_datos');
  end if;

  -- deduplicar
  select coalesce(array_agg(distinct h), '{}') into hits from unnest(hits) as h;
  return hits;
end;
$$;

-- ----------------------------------------------------------------------------
-- Trigger BEFORE INSERT en messages:
--   · valida remitente participante (defensa extra además de RLS)
--   · si detecta fuga → registra en moderation_log y RETURN NULL:
--     el mensaje NO se inserta pero la transacción NO se aborta, así el log
--     persiste. El cliente detecta el bloqueo porque el INSERT devuelve 0 filas.
-- SECURITY DEFINER: es la única vía de escritura hacia moderation_log.
-- ----------------------------------------------------------------------------
create or replace function public.messages_filter_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hits text[];
begin
  if not exists (
    select 1 from public.conversations c
    where c.id = new.conversation_id
      and new.sender_id in (c.student_id, c.landlord_id)
      and c.status = 'active'
  ) then
    raise exception 'No puedes enviar mensajes en esta conversación';
  end if;

  v_hits := public.detect_contact_leak(new.content);

  if array_length(v_hits, 1) > 0 then
    insert into public.moderation_log (user_id, conversation_id, original_content, detected_patterns)
    values (new.sender_id, new.conversation_id, new.content, v_hits);
    return null; -- bloquea el mensaje sin abortar la transacción
  end if;

  return new;
end;
$$;

create trigger messages_filter_before_insert
  before insert on public.messages
  for each row execute function public.messages_filter_before_insert();

-- Mantener last_message_at de la conversación (definer: los usuarios no
-- tienen política de UPDATE sobre conversations para columnas de sistema)
create or replace function public.messages_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations
  set last_message_at = new.created_at
  where id = new.conversation_id;
  return new;
end;
$$;

create trigger messages_after_insert
  after insert on public.messages
  for each row execute function public.messages_after_insert();

-- ============================================================================
-- CONTRACTS: integridad y máquina de estados
-- ============================================================================

-- Al crear: la conversación debe corresponder exactamente a las partes y al
-- inmueble; el inmueble debe pertenecer al arrendador; la fecha no puede ser pasada.
create or replace function public.contracts_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conv record;
begin
  select c.property_id, c.student_id, c.landlord_id into v_conv
  from public.conversations c
  where c.id = new.conversation_id;

  if v_conv is null then
    raise exception 'La conversación no existe';
  end if;
  if v_conv.property_id <> new.property_id
  or v_conv.student_id  <> new.student_id
  or v_conv.landlord_id <> new.landlord_id then
    raise exception 'La propuesta no coincide con la conversación';
  end if;
  if not exists (
    select 1 from public.properties p
    where p.id = new.property_id and p.landlord_id = new.landlord_id
  ) then
    raise exception 'El inmueble no pertenece al arrendador';
  end if;
  -- current_date en el servidor es UTC: a las 20:30 de Bogotá ya sería
  -- "mañana" y rechazaría propuestas que empiezan hoy. El producto opera en
  -- Colombia: la fecha de referencia es la de Bogotá.
  if new.start_date < (now() at time zone 'America/Bogota')::date then
    raise exception 'La fecha de inicio no puede ser pasada';
  end if;
  if new.status <> 'proposed' then
    raise exception 'Un contrato siempre inicia en estado "proposed"';
  end if;

  return new;
end;
$$;

create trigger contracts_before_insert
  before insert on public.contracts
  for each row execute function public.contracts_before_insert();

-- Transiciones válidas y quién puede ejecutarlas:
--   proposed        → accepted | rejected   (solo estudiante)
--   proposed        → cancelled             (solo arrendador)
--   accepted        → pending_payment | active (solo arrendador; v1 mock de pagos)
--   accepted        → cancelled             (cualquiera de las partes)
--   pending_payment → active                (arrendador; luego lo hará el webhook de pagos)
--   pending_payment → cancelled             (cualquiera de las partes)
--   active          → completed             (solo arrendador)
--   active          → cancelled             (cualquiera de las partes)
--   rejected / completed / cancelled        → terminales
create or replace function public.contracts_before_update()
returns trigger
language plpgsql
as $$
declare
  v_actor uuid := auth.uid();
begin
  if new.property_id      is distinct from old.property_id
  or new.landlord_id      is distinct from old.landlord_id
  or new.student_id       is distinct from old.student_id
  or new.conversation_id  is distinct from old.conversation_id
  or new.monthly_rent_cop is distinct from old.monthly_rent_cop
  or new.duration_months  is distinct from old.duration_months
  or new.start_date       is distinct from old.start_date then
    raise exception 'Los términos de un contrato no pueden modificarse; cancélalo y crea una nueva propuesta';
  end if;

  if new.status = old.status then
    return new;
  end if;

  if old.status = 'proposed' and new.status in ('accepted', 'rejected') then
    if v_actor <> old.student_id then
      raise exception 'Solo el estudiante puede aceptar o rechazar la propuesta';
    end if;
    new.responded_at := now();
  elsif old.status = 'proposed' and new.status = 'cancelled' then
    if v_actor <> old.landlord_id then
      raise exception 'Solo el arrendador puede retirar su propuesta';
    end if;
  elsif old.status = 'accepted' and new.status in ('pending_payment', 'active') then
    if v_actor <> old.landlord_id then
      raise exception 'Solo el arrendador puede avanzar el contrato';
    end if;
  elsif old.status = 'accepted' and new.status = 'cancelled' then
    null; -- cualquiera de las partes (RLS ya garantiza que es una de ellas)
  elsif old.status = 'pending_payment' and new.status = 'active' then
    if v_actor <> old.landlord_id then
      raise exception 'Solo el arrendador puede activar el contrato';
    end if;
  elsif old.status = 'pending_payment' and new.status = 'cancelled' then
    null;
  elsif old.status = 'active' and new.status = 'completed' then
    if v_actor <> old.landlord_id then
      raise exception 'Solo el arrendador puede marcar el contrato como completado';
    end if;
  elsif old.status = 'active' and new.status = 'cancelled' then
    null;
  else
    raise exception 'Transición de estado inválida: % → %', old.status, new.status;
  end if;

  return new;
end;
$$;

create trigger contracts_before_update
  before update on public.contracts
  for each row execute function public.contracts_before_update();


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


-- ============================================================================
-- MR CAPITAL — Migración 5: Realtime
--
-- Habilita postgres_changes para chat y contratos. Supabase Realtime respeta
-- RLS con el token del usuario autenticado: cada cliente solo recibe eventos
-- de filas que sus políticas le permiten leer.
-- Los mensajes bloqueados por el filtro anti-fuga nunca generan evento
-- (el trigger devuelve NULL y la fila no se inserta).
-- ============================================================================

alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.conversations;
alter publication supabase_realtime add table public.contracts;


-- ============================================================================
-- MR CAPITAL — Migración 6: helpers del chat (Fase 3)
--
-- La bandeja de chats necesita la tarjeta del inmueble (título, precio, foto)
-- aunque el inmueble ya no esté 'active' (pausado/arrendado): la vista
-- properties_public no sirve en ese caso y la tabla base es invisible para el
-- estudiante. Esta función SECURITY DEFINER expone SOLO campos seguros y SOLO
-- para conversaciones donde quien llama es participante.
-- ============================================================================

create or replace function public.conversation_property_cards(p_conversation_ids uuid[])
returns table (
  conversation_id uuid,
  property_id uuid,
  title text,
  price_cop integer,
  property_type public.property_type,
  property_status public.property_status,
  cover_path text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id,
    p.id,
    p.title,
    p.price_cop,
    p.property_type,
    p.status,
    (
      select ph.storage_path
      from public.property_photos ph
      where ph.property_id = p.id
      order by ph.position, ph.created_at
      limit 1
    )
  from public.conversations c
  join public.properties p on p.id = c.property_id
  where c.id = any (p_conversation_ids)
    and (select auth.uid()) in (c.student_id, c.landlord_id);
$$;

grant execute on function public.conversation_property_cards to authenticated;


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


-- ============================================================================
-- MR CAPITAL — Seed: universidades de Bogotá
-- Coordenadas aproximadas de la sede principal (fuente: OpenStreetMap).
-- Se usan para el filtro "cerca de mi universidad" (radio haversine),
-- donde una precisión de ~100 m es más que suficiente.
-- ============================================================================

insert into public.universities (name, short_name, lat, lng) values
  ('Universidad Nacional de Colombia',            'UNAL',          4.6363, -74.0830),
  ('Universidad de los Andes',                    'Uniandes',      4.6014, -74.0661),
  ('Pontificia Universidad Javeriana',            'Javeriana',     4.6285, -74.0647),
  ('Universidad Externado de Colombia',           'Externado',     4.5930, -74.0672),
  ('Universidad del Rosario',                     'Rosario',       4.6013, -74.0735),
  ('Universidad Distrital Francisco José de Caldas', 'Distrital',  4.6283, -74.0656),
  ('Universidad de La Salle',                     'La Salle',      4.5966, -74.0703),
  ('Universidad Sergio Arboleda',                 'Sergio Arboleda', 4.6577, -74.0563),
  ('Universidad Central',                         'UCentral',      4.6046, -74.0666),
  ('Universidad Jorge Tadeo Lozano',              'Utadeo',        4.6069, -74.0679),
  ('Politécnico Grancolombiano',                  'Poli',          4.6416, -74.0549),
  ('Fundación Universitaria Konrad Lorenz',       'Konrad Lorenz', 4.6465, -74.0620),
  ('Universidad Santo Tomás',                     'USTA',          4.6392, -74.0632),
  ('Universidad Libre',                           'Unilibre',      4.5936, -74.0757),
  ('Universidad EAN',                             'EAN',           4.6636, -74.0562),
  ('Universidad Piloto de Colombia',              'Unipiloto',     4.6330, -74.0650),
  ('Universidad Católica de Colombia',            'UCatólica',     4.6337, -74.0669),
  ('Universidad Militar Nueva Granada',           'UMNG',          4.6837, -74.0450),
  ('Corporación Universitaria Minuto de Dios',    'Uniminuto',     4.7014, -74.0916)
on conflict (name) do nothing;

