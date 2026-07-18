/**
 * Detector anti-desintermediación — ESPEJO 1:1 de public.detect_contact_leak
 * (supabase/migrations/20260717000200_functions_triggers.sql).
 *
 * Doble capa: este detector da feedback inmediato en el cliente (UX); el
 * trigger BEFORE INSERT en la base es la defensa real (un cliente modificado
 * no puede saltárselo). Cualquier cambio de reglas debe aplicarse en AMBOS
 * lados y validarse con la batería compartida de test-cases.ts (que también
 * corre contra el SQL vía RPC en detector.sql.test.ts).
 */

export type LeakPattern =
  | 'email'
  | 'email_ofuscado'
  | 'url'
  | 'dominio'
  | 'dominio_ofuscado'
  | 'telefono'
  | 'telefono_fijo'
  | 'telefono_en_palabras'
  | 'numero_en_palabras'
  | 'red_social'
  | 'handle'
  | 'frase_contacto'
  | 'frase_contacto_datos'

const ACCENTS = 'ÁÀÂÄáàâäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÖóòôöÚÙÛÜúùûüÑñ'
const PLAIN = 'AAAAaaaaEEEEeeeeIIIIiiiiOOOOooooUUUUuuuuNn'

// Los rangos se escriben con escapes \u para que el fuente sea ASCII puro
// (los caracteres invisibles literales rompen el parser).
// Formato/ancho cero (ZWSP..ZWJ, marcas de dirección, word joiner, BOM, soft
// hyphen): se ELIMINAN, para que no rompan la contigüidad de un teléfono.
// eslint-disable-next-line no-misleading-character-class
const ZERO_WIDTH_RE = /[\u200b\u200c\u200d\u200e\u200f\u202a-\u202e\u2060-\u2064\ufeff\u00ad]/g
// Espacios Unicode (nbsp, espacios finos, ideográfico…) → espacio ASCII.
const UNICODE_SPACE_RE = /[\u00a0\u2000-\u200a\u202f\u205f\u3000]/g
// Dígitos fullwidth ０-９ (U+FF10-FF19) → 0-9.
const FULLWIDTH_DIGIT_RE = /[\uff10-\uff19]/g
// Guiones tipográficos (‐‑‒–—―, menos matemático, guion-viñeta) → '-'.
const TYPO_DASH_RE = /[\u2010-\u2015\u2212\u2043]/g
// Punto medio / viñeta → '.' (ya está en la clase de separadores).
const MIDDOT_RE = /[\u00b7\u2022\u2027\u2219]/g

/**
 * lower + sin tildes + folding de caracteres evasivos — espejo EXACTO de
 * public.normalize_for_detection. El folding neutraliza técnicas de evasión
 * que de otro modo pasarían ambas capas (invisibles, dígitos y separadores
 * no-ASCII).
 */
export function normalizeForDetection(text: string): string {
  const folded = (text ?? '')
    .replace(ZERO_WIDTH_RE, '')
    .replace(UNICODE_SPACE_RE, ' ')
    .replace(FULLWIDTH_DIGIT_RE, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0))
    .replace(TYPO_DASH_RE, '-')
    .replace(MIDDOT_RE, '.')
  let out = ''
  for (const ch of folded) {
    const i = ACCENTS.indexOf(ch)
    out += i >= 0 ? (PLAIN[i] ?? ch) : ch
  }
  return out.toLowerCase()
}

/** Separadores que colapsan entre dígitos (espejo del regex SQL, incluye #) */
const DIGIT_SEPARATORS = /(\d)[\s.,;:\-_*/\\#()[\]]+(?=\d)/g

/** "3o1" → "301": la letra o entre dígitos actúa como cero */
const O_AS_ZERO = /(\d)\s*o\s*(?=\d)/g

const MOBILE_RE = /(^|[^0-9])(\+?57)?3[0-9]{9}([^0-9]|$)/
const LANDLINE_RE = /(^|[^0-9])(\+?57)?60[1-9][0-9]{7}([^0-9]|$)/

const DIGIT_WORDS: ReadonlyArray<readonly [RegExp, string]> = [
  [/(^|[^a-z])cero/g, '0'],
  [/(^|[^a-z])uno/g, '1'],
  [/(^|[^a-z])dos/g, '2'],
  [/(^|[^a-z])tres/g, '3'],
  [/(^|[^a-z])cuatro/g, '4'],
  [/(^|[^a-z])cinco/g, '5'],
  [/(^|[^a-z])seis/g, '6'],
  [/(^|[^a-z])siete/g, '7'],
  [/(^|[^a-z])ocho/g, '8'],
  [/(^|[^a-z])nueve/g, '9'],
  // Inglés: el público estudiantil incluye extranjeros que pueden dictar su número
  [/(^|[^a-z])zero/g, '0'],
  [/(^|[^a-z])one/g, '1'],
  [/(^|[^a-z])two/g, '2'],
  [/(^|[^a-z])three/g, '3'],
  [/(^|[^a-z])four/g, '4'],
  [/(^|[^a-z])five/g, '5'],
  [/(^|[^a-z])six/g, '6'],
  [/(^|[^a-z])seven/g, '7'],
  [/(^|[^a-z])eight/g, '8'],
  [/(^|[^a-z])nine/g, '9'],
]

/** Cuenta palabras-dígito (es + en) para el umbral de "número dictado" */
const DIGIT_WORD_COUNT_RE =
  /(^|[^a-z])(cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|zero|one|two|three|four|five|six|seven|eight|nine)(?=$|[^a-z])/g

function collapseDigits(text: string): string {
  return text.replace(O_AS_ZERO, (_m, d: string) => `${d}0`).replace(DIGIT_SEPARATORS, '$1')
}

const UNIT_DIGITS: Record<string, string> = {
  un: '1', uno: '1', dos: '2', tres: '3', cuatro: '4',
  cinco: '5', seis: '6', siete: '7', ocho: '8', nueve: '9',
}
const TENS_DIGITS: Record<string, string> = {
  veinte: '2', treinta: '3', cuarenta: '4', cincuenta: '5',
  sesenta: '6', setenta: '7', ochenta: '8', noventa: '9',
}
const TEENS_DIGITS: Record<string, string> = {
  diez: '10', once: '11', doce: '12', trece: '13', catorce: '14', quince: '15',
  dieciseis: '16', diecisiete: '17', dieciocho: '18', diecinueve: '19',
}

// "cincuenta y cinco" → 55 · "veintidós" → 22 · "quince" → 15 · "treinta" → 30
const TENS_Y_UNIT_RE =
  /(^|[^a-z])(veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa)\s+y\s+(un|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)(?=$|[^a-z])/g
const VEINTI_RE = /(^|[^a-z])veinti(un|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)(?=$|[^a-z])/g
const TEENS_RE = /(^|[^a-z])(diez|once|doce|trece|catorce|quince|dieciseis|diecisiete|dieciocho|diecinueve)(?=$|[^a-z])/g
const BARE_TENS_RE = /(^|[^a-z])(veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa)(?=$|[^a-z])/g

function wordsToDigits(text: string): string {
  // Compuestos primero (los más largos): un teléfono dictado por pares
  // ("tres cero uno cinco cinco cinco cuarenta y cuatro treinta y tres")
  // debe reconstruirse igual que uno dígito a dígito. NO cuentan para el
  // umbral de numero_en_palabras ("quince días" es lenguaje normal).
  let out = text
  out = out.replace(TENS_Y_UNIT_RE, (_m, b: string, tens: string, unit: string) =>
    `${b}${TENS_DIGITS[tens] ?? ''}${UNIT_DIGITS[unit] ?? ''}`)
  out = out.replace(VEINTI_RE, (_m, b: string, unit: string) => `${b}2${UNIT_DIGITS[unit] ?? ''}`)
  out = out.replace(TEENS_RE, (_m, b: string, word: string) => `${b}${TEENS_DIGITS[word] ?? ''}`)
  out = out.replace(BARE_TENS_RE, (_m, b: string, tens: string) => `${b}${TENS_DIGITS[tens] ?? ''}0`)
  for (const [re, digit] of DIGIT_WORDS) {
    out = out.replace(re, (_m, boundary: string) => `${boundary}${digit}`)
  }
  return out
}

/**
 * Devuelve los patrones detectados ('[]' si el mensaje es limpio).
 * Mismo orden y mismas reglas que la función SQL.
 */
export function detectContactLeak(content: string): LeakPattern[] {
  const v = normalizeForDetection(content ?? '')
  const hits = new Set<LeakPattern>()

  // ── 1. Correo electrónico ──────────────────────────────────────────────
  if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/.test(v)) hits.add('email')
  if (
    /[a-z0-9._-]+\s*[([]?\s*(arroba|@)\s*[)\]]?\s*[a-z0-9-]+\s*[([]?\s*(punto|dot|\.)\s*[)\]]?\s*[a-z]{2,}/.test(
      v,
    )
  ) {
    hits.add('email_ofuscado')
  }

  // ── 2. URLs y dominios ─────────────────────────────────────────────────
  if (/(https?:\/\/|www\.)/.test(v)) hits.add('url')
  if (
    /(^|[^a-z0-9.])[a-z0-9][a-z0-9-]*\.(com|co|net|org|io|me|ly|app|link|site|info|xyz|online|store|club|gg|tv|es|mx|dev|page|pro|tech|blog|shop|live|chat|social)($|[^a-z])/.test(
      v,
    )
  ) {
    hits.add('dominio')
  }
  if (/[a-z0-9-]{2,}\s+(punto|dot)\s+(com|co|net|org|me|ly|app)($|[^a-z])/.test(v)) {
    hits.add('dominio_ofuscado')
  }

  // ── 3. Teléfonos numéricos ─────────────────────────────────────────────
  const vNum = collapseDigits(v)
  if (MOBILE_RE.test(vNum)) hits.add('telefono')
  if (LANDLINE_RE.test(vNum)) hits.add('telefono_fijo')

  // ── 4. Números escritos en palabras ────────────────────────────────────
  const vWords = collapseDigits(wordsToDigits(v))
  if (MOBILE_RE.test(vWords) || LANDLINE_RE.test(vWords)) hits.add('telefono_en_palabras')

  const digitWordCount = (v.match(DIGIT_WORD_COUNT_RE) ?? []).length
  if (digitWordCount >= 7) hits.add('numero_en_palabras')

  // ── 5. Redes sociales y mensajería ─────────────────────────────────────
  if (
    /(^|[^a-z])(whatsapp|whats|wasap|guasap|wpp|wsp|telegram|instagram|insta|ig|facebook|face|fb|tiktok|messenger|snapchat|discord|signal|twitter)($|[^a-z])/.test(
      v,
    )
  ) {
    hits.add('red_social')
  }
  if (/(^|[^a-z0-9._%+-])@[a-z0-9_.]{3,}/.test(v)) hits.add('handle')

  // ── 6. Frases de intención de contacto ─────────────────────────────────
  if (
    /(^|[^a-z])(llamame|llameme|marcame|marqueme|timbrame)($|[^a-z])/.test(v) ||
    /(^|[^a-z])(escribeme|escribame|contactame|contacteme)\s+(al|a el|por fuera|afuera|directo|directamente)($|[^a-z])/.test(
      v,
    )
  ) {
    hits.add('frase_contacto')
  }
  if (
    /(^|[^a-z])(mi|tu|su)\s+(numero|num|celular|cel|telefono|tel|correo|email|mail|contacto)($|[^a-z])/.test(
      v,
    )
  ) {
    hits.add('frase_contacto_datos')
  }

  return [...hits]
}

/** Mensaje de política que ve el usuario cuando su mensaje se bloquea */
export const BLOCKED_MESSAGE_EXPLANATION =
  'Tu mensaje parece incluir datos de contacto (teléfono, correo, redes o enlaces). ' +
  'Para proteger a ambas partes y garantizar el proceso, toda la comunicación debe ocurrir dentro de la plataforma.'
