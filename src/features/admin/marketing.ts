import { supabase } from '@/lib/supabase'

/**
 * Los planes de marketing viven en la tabla admin_docs (legible solo por admins
 * vía RLS) con UNA clave por mes, siguiendo la convención:
 *
 *   marketing_plan_YYYY_MM      p. ej. marketing_plan_2026_07 → "Julio 2026"
 *
 * Así el hub es totalmente data-driven: cargar el plan de un mes nuevo en
 * Supabase hace aparecer su recuadro sin tocar el código.
 */
export const MARKETING_KEY_PREFIX = 'marketing_plan_'

export interface MarketingPlanMeta {
  key: string
  year: number
  /** 1-12 */
  month: number
  updatedAt: string
}

const KEY_RE = /^marketing_plan_(\d{4})_(\d{2})$/

/** 'marketing_plan_2026_07' → { year: 2026, month: 7 } (null si no cumple la convención) */
export function parsePlanKey(key: string): { year: number; month: number } | null {
  const match = KEY_RE.exec(key)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  if (month < 1 || month > 12) return null
  return { year, month }
}

const monthNameFmt = new Intl.DateTimeFormat('es-CO', { month: 'long' })

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** (2026, 7) → "Julio 2026" */
export function formatPlanMonth(year: number, month: number): string {
  return `${capitalize(monthNameFmt.format(new Date(year, month - 1, 1)))} ${year}`
}

/** (2026, 7) → "Julio" (solo el nombre del mes, para insignias) */
export function formatMonthName(year: number, month: number): string {
  return capitalize(monthNameFmt.format(new Date(year, month - 1, 1)))
}

/**
 * Lista los planes cargados (solo metadatos: clave + fecha de actualización),
 * del mes más reciente al más antiguo. admin_docs es diminuta, así que traemos
 * las filas del prefijo y validamos la convención en el cliente.
 */
export async function getMarketingPlans(): Promise<MarketingPlanMeta[]> {
  const { data, error } = await supabase
    .from('admin_docs')
    .select('key, updated_at')
    .like('key', `${MARKETING_KEY_PREFIX}%`)
  if (error) throw error

  const plans: MarketingPlanMeta[] = []
  for (const row of data ?? []) {
    const parsed = parsePlanKey(row.key)
    if (!parsed) continue
    plans.push({
      key: row.key,
      year: parsed.year,
      month: parsed.month,
      updatedAt: row.updated_at,
    })
  }
  plans.sort((a, b) => b.year - a.year || b.month - a.month)
  return plans
}

/** HTML autónomo del plan de un mes específico (null si no existe). */
export async function getMarketingPlanHtml(key: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('admin_docs')
    .select('html')
    .eq('key', key)
    .maybeSingle()
  if (error) throw error
  return data?.html ?? null
}
