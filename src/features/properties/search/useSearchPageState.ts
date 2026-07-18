import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useProfile } from '@/features/auth/useProfile'
import { DEFAULT_SEARCH_FILTERS, type SearchFilters } from '@/schemas/property.schema'
import { filtersFromSearchParams, filtersToSearchParams } from './searchParams'

/**
 * La URL es la única fuente de verdad de los filtros de búsqueda.
 * Este hook la traduce a `SearchFilters` y expone mutadores que reescriben
 * los search params (replace: true para no ensuciar el historial).
 */
export function useSearchPageState() {
  const [searchParams, setSearchParams] = useSearchParams()

  const filters = useMemo(() => filtersFromSearchParams(searchParams), [searchParams])

  // Ref con los filtros vigentes para que los callbacks diferidos (debounce)
  // no apliquen un parche sobre una foto vieja de los filtros.
  const filtersRef = useRef(filters)
  useEffect(() => {
    filtersRef.current = filters
  }, [filters])

  const setFilters = useCallback(
    (next: SearchFilters) => {
      setSearchParams(filtersToSearchParams(next), { replace: true })
    },
    [setSearchParams],
  )

  const patchFilters = useCallback(
    (patch: Partial<SearchFilters>) => {
      setFilters({ ...filtersRef.current, ...patch })
    },
    [setFilters],
  )

  // Promesa del onboarding: al estudiante con universidad guardada se le
  // preselecciona su campus, SOLO si llegó sin filtros (URL vacía) y una única
  // vez por montaje — "Limpiar filtros" o un enlace compartido no se pisan.
  const profileQuery = useProfile()
  const prefilledRef = useRef(false)
  useEffect(() => {
    if (prefilledRef.current) return
    if (searchParams.toString() !== '') {
      prefilledRef.current = true
      return
    }
    const profile = profileQuery.data
    if (profile?.role === 'student' && profile.university_id) {
      prefilledRef.current = true
      setFilters({ ...DEFAULT_SEARCH_FILTERS, universityId: profile.university_id })
    }
  }, [profileQuery.data, searchParams, setFilters])

  return { filters, setFilters, patchFilters }
}

/** Callback debounced con `cancel()` para descartar el temporizador pendiente */
export interface DebouncedCallback<Args extends unknown[]> {
  (...args: Args): void
  /** Descarta el temporizador pendiente sin invocar `fn` */
  cancel: () => void
}

/**
 * Devuelve una versión debounced y estable de `fn`. La última invocación gana;
 * el temporizador pendiente se cancela al desmontar o al llamar `cancel()`.
 */
export function useDebouncedCallback<Args extends unknown[]>(
  fn: (...args: Args) => void,
  delayMs: number,
): DebouncedCallback<Args> {
  const fnRef = useRef(fn)
  useEffect(() => {
    fnRef.current = fn
  }, [fn])

  const timerRef = useRef<number | null>(null)
  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    },
    [],
  )

  return useMemo<DebouncedCallback<Args>>(
    () =>
      Object.assign(
        (...args: Args) => {
          if (timerRef.current !== null) window.clearTimeout(timerRef.current)
          timerRef.current = window.setTimeout(() => {
            timerRef.current = null
            fnRef.current(...args)
          }, delayMs)
        },
        {
          cancel: () => {
            if (timerRef.current !== null) {
              window.clearTimeout(timerRef.current)
              timerRef.current = null
            }
          },
        },
      ),
    [delayMs],
  )
}
