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
