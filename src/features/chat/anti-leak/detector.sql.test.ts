/**
 * Integración: la MISMA batería contra public.detect_contact_leak vía RPC.
 * Garantiza que el espejo TS y la función SQL nunca divergen.
 *
 * Se salta automáticamente si no hay credenciales en .env.local o si el
 * esquema aún no está aplicado (proyecto sin aprovisionar).
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { NEGATIVE_CASES, POSITIVE_CASES } from './test-cases'

interface SupabaseEnv {
  url: string
  key: string
}

function loadEnv(): SupabaseEnv | null {
  const file = resolve(process.cwd(), '.env.local')
  if (!existsSync(file)) return null
  const text = readFileSync(file, 'utf8')
  const get = (name: string) => text.match(new RegExp(`^${name}=(.+)$`, 'm'))?.[1]?.trim()
  const url = get('VITE_SUPABASE_URL')
  const key = get('VITE_SUPABASE_ANON_KEY')
  if (!url || !key || key.includes('PEGA_AQUI')) return null
  return { url, key }
}

async function rpcDetect(env: SupabaseEnv, content: string): Promise<string[] | 'no-schema'> {
  const res = await fetch(`${env.url}/rest/v1/rpc/detect_contact_leak`, {
    method: 'POST',
    headers: {
      apikey: env.key,
      Authorization: `Bearer ${env.key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_content: content }),
  })
  if (res.status === 404) return 'no-schema'
  if (!res.ok) throw new Error(`RPC detect_contact_leak HTTP ${res.status}: ${await res.text()}`)
  return (await res.json()) as string[]
}

const env = loadEnv()

describe.skipIf(!env)('detect_contact_leak (SQL vía RPC) — paridad con el espejo TS', () => {
  it(
    'la batería completa produce el mismo veredicto bloquear/permitir en SQL',
    { timeout: 120_000 },
    async () => {
      const supa = env!
      const probe = await rpcDetect(supa, 'sonda')
      if (probe === 'no-schema') {
        console.warn('⚠ Esquema no aplicado en Supabase: ejecuta supabase/setup-completo.sql. Test omitido.')
        return
      }

      const cases = [
        ...POSITIVE_CASES.map((c) => ({ ...c, shouldBlock: true })),
        ...NEGATIVE_CASES.map((c) => ({ ...c, shouldBlock: false })),
      ]

      const failures: string[] = []
      const batchSize = 8
      for (let i = 0; i < cases.length; i += batchSize) {
        const batch = cases.slice(i, i + batchSize)
        const results = await Promise.all(
          batch.map(async (c) => ({ ...c, hits: await rpcDetect(supa, c.content) })),
        )
        for (const r of results) {
          if (r.hits === 'no-schema') continue
          const blocked = r.hits.length > 0
          if (blocked !== r.shouldBlock) {
            failures.push(
              `${r.shouldBlock ? 'NO BLOQUEÓ' : 'FALSO POSITIVO'} [${r.hits.join(', ')}]: "${r.content}" (${r.reason})`,
            )
          }
        }
      }

      expect(failures, `divergencias SQL↔batería:\n${failures.join('\n')}`).toEqual([])
    },
  )
})
