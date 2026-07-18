/**
 * Crea cuentas demo (arrendador + estudiante) y publica inmuebles de muestra.
 * Uso: node scripts/seed-demo.mjs   (lee credenciales de .env.local)
 * Idempotente: si una cuenta ya existe, inicia sesión en su lugar.
 */
import { readFileSync } from 'node:fs'

const env = readFileSync('.env.local', 'utf8')
const URL = env.match(/VITE_SUPABASE_URL=(.+)/)[1].trim()
const KEY = env.match(/VITE_SUPABASE_ANON_KEY=(.+)/)[1].trim()

const PASSWORD = 'MrCapital2026!'
const LANDLORD = { email: 'arrendador@mrcapital.co', fullName: 'Carlos Restrepo', role: 'landlord' }
const STUDENT = { email: 'estudiante@mrcapital.co', fullName: 'Valentina Gómez', role: 'student' }

const base = { apikey: KEY, 'Content-Type': 'application/json' }

async function api(path, init = {}) {
  const res = await fetch(`${URL}${path}`, { ...init, headers: { ...base, ...(init.headers ?? {}) } })
  const text = await res.text()
  let json
  try { json = text ? JSON.parse(text) : null } catch { json = text }
  return { status: res.status, ok: res.ok, json }
}

/** Registra o, si ya existe, inicia sesión. Devuelve { userId, token, confirmed } */
async function ensureUser(u) {
  const signup = await api('/auth/v1/signup', {
    method: 'POST',
    body: JSON.stringify({
      email: u.email,
      password: PASSWORD,
      data: { role: u.role, full_name: u.fullName },
    }),
  })

  if (signup.ok && signup.json?.access_token) {
    return { userId: signup.json.user.id, token: signup.json.access_token, confirmed: true, created: true }
  }
  // Ya registrado o requiere confirmación: intentar iniciar sesión
  const login = await api('/auth/v1/token?grant_type=password', {
    method: 'POST',
    body: JSON.stringify({ email: u.email, password: PASSWORD }),
  })
  if (login.ok && login.json?.access_token) {
    return { userId: login.json.user.id, token: login.json.access_token, confirmed: true, created: false }
  }
  // No hay sesión: probablemente falta confirmar el correo
  return {
    userId: signup.json?.user?.id ?? null,
    token: null,
    confirmed: false,
    error: login.json?.error_description || login.json?.msg || signup.json?.msg || 'sin sesión',
  }
}

const authed = (token) => ({ Authorization: `Bearer ${token}` })

const P = (o) => ({
  amenities: [], rules: [], services_included: [], deposit_cop: null,
  ...o,
})

async function main() {
  console.log(`Proyecto: ${URL}\n`)

  const landlord = await ensureUser(LANDLORD)
  const student = await ensureUser(STUDENT)

  console.log(`Arrendador (${LANDLORD.email}): ${landlord.confirmed ? '✅ listo' : '⚠ ' + landlord.error}`)
  console.log(`Estudiante (${STUDENT.email}): ${student.confirmed ? '✅ listo' : '⚠ ' + student.error}`)

  if (!landlord.confirmed || !student.confirmed) {
    console.log('\n⚠ Las cuentas no tienen sesión. Desactiva "Confirm email" en Supabase →')
    console.log('  Authentication → Sign In / Providers → Email, y vuelve a ejecutar este script.')
    return
  }

  // Universidad para el estudiante (Javeriana) — set en su perfil
  const unis = await api('/rest/v1/universities?select=id,name,lat,lng', { headers: authed(student.token) })
  const javeriana = unis.json.find((u) => u.name.includes('Javeriana')) ?? unis.json[0]
  await api(`/rest/v1/profiles?id=eq.${student.userId}`, {
    method: 'PATCH',
    headers: { ...authed(student.token), Prefer: 'return=minimal' },
    body: JSON.stringify({ university_id: javeriana.id }),
  })

  // ¿Ya hay inmuebles de este arrendador? (idempotencia)
  const existing = await api('/rest/v1/properties?select=id', { headers: authed(landlord.token) })
  if (Array.isArray(existing.json) && existing.json.length > 0) {
    console.log(`\nEl arrendador ya tiene ${existing.json.length} inmueble(s); no se crean duplicados.`)
  } else {
    const props = [
      P({
        title: 'Habitación amoblada a 5 min de la Javeriana',
        description:
          'Habitación cómoda y luminosa en apartamento compartido, ideal para estudiantes. Incluye escritorio, clóset y baño compartido. Zona segura, cerca de transporte y universidades del centro.',
        property_type: 'habitacion', price_cop: 750000, deposit_cop: 750000,
        locality: 'Chapinero', neighborhood: 'Chapinero Central',
        address_private: 'Carrera 5 # 45-20, apto 302', lat: 4.6285, lng: -74.0647,
        amenities: ['wifi', 'amoblado', 'escritorio', 'closet', 'zona_estudio'],
        services_included: ['agua', 'luz', 'internet'], rules: ['no_fumar', 'solo_estudiantes'],
      }),
      P({
        title: 'Apartaestudio moderno en Teusaquillo para estudiantes',
        description:
          'Apartaestudio independiente totalmente amoblado, con cocina equipada y excelente iluminación natural. A pocas cuadras de la Universidad Nacional. Perfecto para quien busca privacidad y tranquilidad para estudiar.',
        property_type: 'apartaestudio', price_cop: 1350000, deposit_cop: 1350000,
        locality: 'Teusaquillo', neighborhood: 'La Soledad',
        address_private: 'Calle 39 # 19-45', lat: 4.6301, lng: -74.0801,
        amenities: ['wifi', 'amoblado', 'cocina_equipada', 'bano_privado', 'lavadora', 'escritorio'],
        services_included: ['agua', 'luz', 'gas', 'internet', 'administracion'],
        rules: ['no_fumar', 'no_fiestas'],
      }),
      P({
        title: 'Apartamento compartido cerca de Los Andes',
        description:
          'Amplio apartamento de tres habitaciones para compartir entre estudiantes, en el corazón de La Candelaria. Espacios comunes cómodos, zona de estudio y muy cerca de las principales universidades del centro histórico.',
        property_type: 'apartamento', price_cop: 2200000, deposit_cop: 2200000,
        locality: 'La Candelaria', neighborhood: 'Las Aguas',
        address_private: 'Carrera 2 # 18-30', lat: 4.6009, lng: -74.0665,
        amenities: ['wifi', 'amoblado', 'cocina_equipada', 'lavadora', 'zona_estudio', 'terraza'],
        services_included: ['agua', 'luz', 'internet', 'aseo_zonas_comunes'],
        rules: ['no_fumar', 'mascotas_ok', 'solo_estudiantes'],
      }),
    ]

    let created = 0
    for (const p of props) {
      const r = await api('/rest/v1/properties', {
        method: 'POST',
        headers: { ...authed(landlord.token), Prefer: 'return=minimal' },
        body: JSON.stringify({ ...p, landlord_id: landlord.userId, status: 'active' }),
      })
      if (r.ok) created++
      else console.log(`  ✘ ${p.title}: HTTP ${r.status} ${JSON.stringify(r.json).slice(0, 120)}`)
    }
    console.log(`\nInmuebles activos publicados: ${created}/${props.length}`)
  }

  console.log('\n──────────────── CUENTAS DEMO ────────────────')
  console.log(`  Arrendador → ${LANDLORD.email}  ·  contraseña: ${PASSWORD}`)
  console.log(`  Estudiante → ${STUDENT.email}  ·  contraseña: ${PASSWORD}`)
  console.log('───────────────────────────────────────────────')
}

main().catch((e) => { console.error(e); process.exit(1) })
