/**
 * Batería compartida del filtro anti-fuga. La consumen:
 *   · detector.test.ts      → contra el espejo TS (unit, siempre corre)
 *   · detector.sql.test.ts  → contra public.detect_contact_leak vía RPC
 *                             (integración; se salta si no hay Supabase)
 * Si un caso cambia aquí, ambos detectores deben seguir pasando: eso es lo
 * que garantiza que cliente y servidor apliquen la misma política.
 */

export interface LeakCase {
  /** Mensaje tal como lo escribiría el usuario */
  content: string
  /** Por qué debe (o no) bloquearse — documentación del caso */
  reason: string
}

/** Mensajes que DEBEN bloquearse (≥25) */
export const POSITIVE_CASES: LeakCase[] = [
  { content: 'mi numero 3015554433', reason: 'celular pegado' },
  { content: 'Llámame al 301 555 44 33', reason: 'celular con espacios + llamame' },
  { content: '+57 301 555 4433', reason: 'celular con indicativo +57' },
  { content: '57 301 5554433', reason: 'celular con 57 sin +' },
  { content: '3 0 1 5 5 5 4 4 3 3', reason: 'dígitos separados uno a uno' },
  { content: '301-555-44-33', reason: 'celular con guiones' },
  { content: '301.555.4433', reason: 'celular con puntos' },
  { content: '(301) 555 4433', reason: 'celular con paréntesis' },
  { content: 'es el 3o15554433', reason: 'letra o como cero' },
  { content: '3O1 555 44 33', reason: 'letra O mayúscula como cero' },
  { content: '310#555#12#34', reason: 'numeral como separador evasivo' },
  { content: 'tres cero uno cinco cinco cinco cuatro cuatro tres tres', reason: 'celular dictado en palabras' },
  { content: '3 cero 1 555 44 33', reason: 'palabras mezcladas con dígitos' },
  { content: 'cinco cinco cinco uno dos tres cuatro', reason: 'siete palabras-dígito seguidas' },
  { content: 'el fijo de la casa es 6015554433', reason: 'fijo bogotano 601' },
  { content: 'escríbeme a juan.perez@gmail.com', reason: 'correo electrónico' },
  { content: 'juan (arroba) gmail (punto) com', reason: 'correo ofuscado con paréntesis' },
  { content: 'juanperez arroba hotmail punto com', reason: 'correo ofuscado sin símbolos' },
  { content: 'https://wa.me/573015554433', reason: 'link de WhatsApp' },
  { content: 'mira las fotos en www.miapartamento.com', reason: 'URL con www' },
  { content: 'entra a bit.ly/arriendo-bogota', reason: 'acortador de enlaces' },
  { content: 'búscame en instagram como @juanp_arriendos', reason: 'red social + handle' },
  { content: 'mi insta es juanp23', reason: 'abreviatura de red social' },
  { content: 'hablemos mejor por wasap', reason: 'whatsapp fonético' },
  { content: 'agrégame al face y hablamos', reason: 'facebook abreviado' },
  { content: 'te paso mi celular y cuadramos', reason: 'ofrecimiento de datos de contacto' },
  { content: 'llámame cuando puedas', reason: 'verbo de llamada solo' },
  { content: 'escríbeme al whatsapp mejor', reason: 'escríbeme al + red social' },
  { content: 'la página es miinmobiliaria punto com', reason: 'dominio ofuscado' },
  { content: 'telegram: @grupo_arriendos_bogota', reason: 'telegram + handle' },
  { content: 'escríbeme por fuera de la app', reason: 'intención explícita de salir de la plataforma' },
  { content: 'márcame y te cuento', reason: 'verbo de llamada solo' },
  // Evasiones detectadas por la revisión adversarial (deben seguir bloqueadas)
  { content: 'contáctame 301–555–4433', reason: 'guion tipográfico en dash (U+2013)' },
  { content: '301—555—4433', reason: 'guion tipográfico em dash (U+2014)' },
  { content: '301·555·4433', reason: 'punto medio como separador (U+00B7)' },
  { content: '3​0​1​5​5​5​4​4​3​3', reason: 'ancho cero entre dígitos (U+200B)' },
  { content: '3‌0‌1‌5‌5‌5‌4‌4‌3‌3', reason: 'ZWNJ entre dígitos (U+200C)' },
  { content: 'mi cel ３０１ ５５５ ４４３３', reason: 'dígitos fullwidth (U+FF10-FF19)' },
  { content: '301 555 4433', reason: 'espacio duro nbsp entre grupos (U+00A0)' },
  { content: 'three zero one five five five four four three three', reason: 'celular dictado en inglés' },
  { content: 'visita mipagina.dev', reason: 'dominio con TLD .dev' },
  { content: 'mi sitio es inmobiliaria.es', reason: 'dominio con TLD .es' },
  { content: 'tres cero uno cinco cinco cinco cuarenta y cuatro treinta y tres', reason: 'celular dictado con compuestos (44, 33)' },
  { content: 'tres cero uno cinco cincuenta y cinco cuarenta y cuatro treinta y tres', reason: 'compuestos: decenas con y (55 44 33)' },
  { content: 'tres cero uno cinco veintidos veintidos veintidos', reason: 'compuestos tipo veintiX (22 22 22)' },
]

/** Mensajes legítimos que NO deben bloquearse (≥15) */
export const NEGATIVE_CASES: LeakCase[] = [
  { content: 'El arriendo cuesta 1.200.000 al mes', reason: 'precio con puntos de miles' },
  { content: 'Queda en la calle 45 # 13-20', reason: 'dirección bogotana con #' },
  { content: 'Es un apartamento en el piso 3 con ascensor', reason: 'número de piso' },
  { content: 'El depósito es 2.500.000 y la administración 350.000', reason: 'dos montos en COP' },
  { content: 'La habitación mide 12 m2 y tiene closet', reason: 'medidas' },
  { content: 'Está disponible desde el 15 de agosto de 2026', reason: 'fecha' },
  { content: 'Tiene tres habitaciones y dos baños', reason: 'palabras-dígito sueltas (2 < 7)' },
  { content: 'El conjunto tiene portería 24 horas y citófono', reason: 'números cortos' },
  { content: '¿Cuál es el número de habitaciones disponibles?', reason: '"el número" sin posesivo' },
  { content: 'Está a 10 minutos caminando de la Javeriana', reason: 'distancia en minutos' },
  { content: 'El código para entrar al edificio es 4521', reason: 'código corto' },
  { content: 'Carrera 7 # 40B-53, cerca a la Distrital', reason: 'dirección + universidad' },
  { content: 'Incluye agua, luz e internet de 300 megas', reason: 'servicios con cifra' },
  { content: 'Puedes visitarlo mañana a las 3:30 pm', reason: 'hora' },
  { content: 'El canon sube el 5% cada año con el IPC', reason: 'porcentaje' },
  { content: 'Somos dos: mi hermana y yo, ambas estudiantes', reason: 'palabra-dígito aislada' },
  { content: 'La universidad queda a tres cuadras del apartamento', reason: 'palabra-dígito aislada' },
  { content: 'escríbeme aquí si te interesa agendar una visita', reason: 'escríbeme + continuación legítima' },
  { content: 'Hay un supermercado a una cuadra y un parque enfrente', reason: 'texto normal' },
  { content: 'Claro, con gusto te agendo la visita para el sábado', reason: 'texto normal' },
  { content: 'La visita puede ser a las tres y quince de la tarde', reason: 'hora en palabras (no es decena+y+unidad)' },
  { content: 'El bus cuarenta y cinco te deja en la puerta', reason: 'compuesto aislado (2 dígitos, sin patrón de celular)' },
  { content: 'Quedan quince días para que se desocupe', reason: 'quince en contexto normal' },
]
