-- ============================================================================
-- MR CAPITAL — PARCHE: corrige el filtro anti-fuga (detect_contact_leak)
-- Ejecutar en Supabase Dashboard > SQL Editor. Idempotente (create or replace).
-- Corrige el bug 22P02 (array_append) y sincroniza la deteccion con el cliente.
-- ============================================================================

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
