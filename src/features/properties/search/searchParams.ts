import { LOCALIDADES } from '@/config/constants'
import {
  DEFAULT_SEARCH_FILTERS,
  searchFiltersSchema,
  type SearchFilters,
} from '@/schemas/property.schema'

/**
 * Serialización de filtros ↔ URL (?precio_max=900000&localidad=Chapinero,Suba…)
 * para que las búsquedas sean compartibles y sobrevivan al refresh.
 */

const KEYS = {
  minPrice: 'precio_min',
  maxPrice: 'precio_max',
  localities: 'localidad',
  types: 'tipo',
  universityId: 'universidad',
  radiusKm: 'radio_km',
  amenities: 'amenities',
  availableBefore: 'disponible',
} as const

export function filtersToSearchParams(filters: SearchFilters): URLSearchParams {
  const params = new URLSearchParams()
  if (filters.minPrice !== null) params.set(KEYS.minPrice, String(filters.minPrice))
  if (filters.maxPrice !== null) params.set(KEYS.maxPrice, String(filters.maxPrice))
  if (filters.localities.length > 0) params.set(KEYS.localities, filters.localities.join(','))
  if (filters.types.length > 0) params.set(KEYS.types, filters.types.join(','))
  if (filters.universityId) {
    params.set(KEYS.universityId, filters.universityId)
    if (filters.radiusKm !== DEFAULT_SEARCH_FILTERS.radiusKm) {
      params.set(KEYS.radiusKm, String(filters.radiusKm))
    }
  }
  if (filters.amenities.length > 0) params.set(KEYS.amenities, filters.amenities.join(','))
  if (filters.availableBefore) params.set(KEYS.availableBefore, filters.availableBefore)
  return params
}

export function filtersFromSearchParams(params: URLSearchParams): SearchFilters {
  const num = (key: string): number | null => {
    const raw = params.get(key)
    if (!raw) return null
    const value = Number(raw)
    return Number.isFinite(value) ? value : null
  }
  const list = (key: string): string[] =>
    params.get(key)?.split(',').map((s) => s.trim()).filter(Boolean) ?? []

  const candidate = {
    minPrice: num(KEYS.minPrice),
    maxPrice: num(KEYS.maxPrice),
    localities: list(KEYS.localities).filter((l) =>
      (LOCALIDADES as readonly string[]).includes(l),
    ),
    types: list(KEYS.types).filter((t) =>
      ['habitacion', 'apartaestudio', 'apartamento'].includes(t),
    ),
    universityId: params.get(KEYS.universityId),
    radiusKm: num(KEYS.radiusKm) ?? DEFAULT_SEARCH_FILTERS.radiusKm,
    amenities: list(KEYS.amenities),
    availableBefore: params.get(KEYS.availableBefore),
  }

  // Degradación POR CAMPO: un parámetro corrupto en la URL (p. ej.
  // ?precio_min=0&localidad=Chapinero) descarta solo ese valor, no el resto
  // de filtros válidos del enlace compartido.
  const shape = searchFiltersSchema.shape
  const candidateRecord = candidate as Record<keyof SearchFilters, unknown>
  const result: Record<string, unknown> = { ...DEFAULT_SEARCH_FILTERS }
  for (const key of Object.keys(shape) as Array<keyof SearchFilters>) {
    const parsed = shape[key].safeParse(candidateRecord[key])
    if (parsed.success) result[key] = parsed.data
  }
  return result as SearchFilters
}

export function countActiveFilters(filters: SearchFilters): number {
  let count = 0
  if (filters.minPrice !== null || filters.maxPrice !== null) count++
  if (filters.localities.length > 0) count++
  if (filters.types.length > 0) count++
  if (filters.universityId) count++
  if (filters.amenities.length > 0) count++
  if (filters.availableBefore) count++
  return count
}
