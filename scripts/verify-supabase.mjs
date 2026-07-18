/**
 * Verifica que el proyecto Supabase esté aprovisionado correctamente:
 * migraciones aplicadas, seed cargado, RPCs y bucket de Storage presentes.
 *
 * Uso: node scripts/verify-supabase.mjs
 * Lee VITE_SUPABASE_URL y la key de .env.local (o .env.example como fallback).
 * Nunca imprime la key.
 */
import { readFileSync, existsSync } from 'node:fs'

function loadEnv() {
  const candidates = ['.env.local', '.env.example']
  for (const file of candidates) {
    if (!existsSync(file)) continue
    const text = readFileSync(file, 'utf8')
    const get = (name) => text.match(new RegExp(`^${name}=(.+)$`, 'm'))?.[1]?.trim()
    const url = get('VITE_SUPABASE_URL')
    const key = get('VITE_SUPABASE_ANON_KEY')
    if (url && key && !url.includes('TU-PROYECTO') && !key.includes('TU-ANON')) {
      return { url, key, file }
    }
  }
  console.error('No hay credenciales configuradas en .env.local')
  process.exit(1)
}

const { url, key, file } = loadEnv()
console.log(`Verificando ${url} (credenciales de ${file})`)
if (key.startsWith('sb_secret_')) {
  console.warn('⚠ ADVERTENCIA: la key configurada es SECRETA (sb_secret_). El frontend debe usar la key publishable (sb_publishable_) o la anon legacy. Nunca despliegues con esta key.')
}

const headers = { apikey: key, Authorization: `Bearer ${key}` }
let failures = 0

async function check(name, fn) {
  try {
    const detail = await fn()
    console.log(`  ✔ ${name}${detail ? ` — ${detail}` : ''}`)
  } catch (error) {
    failures++
    console.error(`  ✘ ${name} — ${error.message}`)
  }
}

async function getJson(path, init = {}) {
  const res = await fetch(`${url}${path}`, { ...init, headers: { ...headers, ...(init.headers ?? {}) } })
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`)
  return res.json()
}

await check('Tabla universities (seed)', async () => {
  const rows = await getJson('/rest/v1/universities?select=name')
  if (!Array.isArray(rows) || rows.length < 19) throw new Error(`solo ${rows.length} filas; ¿falta el seed?`)
  return `${rows.length} universidades`
})

await check('Vista properties_public', async () => {
  const rows = await getJson('/rest/v1/properties_public?select=id&limit=1')
  return `${rows.length} inmuebles activos`
})

await check('RPC search_properties', async () => {
  const rows = await getJson('/rest/v1/rpc/search_properties', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  })
  return `${rows.length} resultados`
})

await check('RPC detect_contact_leak (filtro anti-fuga)', async () => {
  const hits = await getJson('/rest/v1/rpc/detect_contact_leak', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_content: 'escribeme al 3 0 1 555 44 33 o por wasap' }),
  })
  if (!Array.isArray(hits) || hits.length === 0) throw new Error('no detectó un caso obvio')
  return `detecta: [${hits.join(', ')}]`
})

await check('detect_contact_leak no bloquea texto legítimo', async () => {
  const hits = await getJson('/rest/v1/rpc/detect_contact_leak', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_content: 'El arriendo cuesta 1.200.000 y queda en la calle 45 # 13-20, piso 3' }),
  })
  if (hits.length > 0) throw new Error(`falso positivo: [${hits.join(', ')}]`)
  return 'texto limpio pasa'
})

await check('Bucket property-photos', async () => {
  const res = await fetch(`${url}/storage/v1/object/list/property-photos`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefix: '', limit: 1 }),
  })
  if (res.status === 400 || res.status === 404) throw new Error(`el bucket no existe (HTTP ${res.status})`)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return 'existe'
})

console.log(failures === 0 ? '\nTodo listo ✅' : `\n${failures} verificaciones fallaron ❌`)
process.exit(failures === 0 ? 0 : 1)
