import { useEffect, useMemo, useState } from 'react'
import {
  CircleAlert,
  List as ListIcon,
  Map as MapIcon,
  RotateCcw,
  SearchX,
  SlidersHorizontal,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/shared/EmptyState'
import {
  PropertyCard,
  PropertyCardSkeleton,
} from '@/features/properties/components/PropertyCard'
import { usePhotosByPropertyIds, useSearchProperties } from '@/features/properties/hooks'
import { useUniversities } from '@/hooks/useUniversities'
import { cn } from '@/lib/utils'
import { DEFAULT_SEARCH_FILTERS } from '@/schemas/property.schema'
import { useUiStore } from '@/stores/ui.store'
import { SearchFiltersPanel } from './SearchFiltersPanel'
import { SearchMap } from './SearchMap'
import { countActiveFilters } from './searchParams'
import { useSearchPageState } from './useSearchPageState'

const SKELETON_COUNT = 6

/** Búsqueda pública: filtros en la URL, lista de tarjetas y mapa sincronizado */
export default function SearchPage() {
  const { filters, setFilters } = useSearchPageState()
  const searchQuery = useSearchProperties(filters)
  const results = useMemo(() => searchQuery.data ?? [], [searchQuery.data])

  const propertyIds = useMemo(() => results.map((r) => r.id), [results])
  const photosQuery = usePhotosByPropertyIds(propertyIds)

  const universitiesQuery = useUniversities()
  const selectedUniversity = useMemo(
    () =>
      filters.universityId
        ? (universitiesQuery.data?.find((u) => u.id === filters.universityId) ?? null)
        : null,
    [filters.universityId, universitiesQuery.data],
  )

  const viewMode = useUiStore((s) => s.searchViewMode)
  const setViewMode = useUiStore((s) => s.setSearchViewMode)
  const setHighlightedPropertyId = useUiStore((s) => s.setHighlightedPropertyId)

  // Al navegar al detalle el mouseleave del marcador nunca dispara: limpiar el
  // resaltado global al desmontar para que no reaparezca pegado al volver.
  useEffect(
    () => () => {
      setHighlightedPropertyId(null)
    },
    [setHighlightedPropertyId],
  )

  const [filtersOpen, setFiltersOpen] = useState(false)
  const activeCount = countActiveFilters(filters)

  const countText = searchQuery.isPending
    ? 'Buscando inmuebles…'
    : searchQuery.isError
      ? 'No se pudo completar la búsqueda'
      : results.length === 1
        ? '1 inmueble encontrado'
        : `${results.length} inmuebles encontrados`

  return (
    <div className="lg:flex">
      {/* Columna de filtros + resultados (scroll propio en desktop) */}
      <section
        aria-label="Resultados de búsqueda"
        className={cn(
          'w-full px-4 py-6 lg:h-[calc(100dvh-4rem)] lg:w-[55%] lg:overflow-y-auto lg:px-6',
          viewMode === 'map' && 'hidden lg:block',
        )}
      >
        <div className="mx-auto max-w-3xl lg:mx-0 lg:max-w-none">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold">Buscar inmuebles</h1>
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {countText}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => setFiltersOpen((open) => !open)}
              aria-expanded={filtersOpen}
              aria-controls="panel-filtros"
            >
              <SlidersHorizontal aria-hidden />
              Busca cerca a tu universidad
              {activeCount > 0 ? (
                <Badge className="ml-0.5 px-1.5" aria-label={`${activeCount} filtros activos`}>
                  {activeCount}
                </Badge>
              ) : null}
            </Button>
          </div>

          {filtersOpen ? (
            <div id="panel-filtros" className="mb-6 rounded-2xl border bg-card p-4">
              <SearchFiltersPanel
                filters={filters}
                onChange={setFilters}
                resultCount={searchQuery.data ? searchQuery.data.length : null}
              />
            </div>
          ) : null}

          {searchQuery.isPending ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {Array.from({ length: SKELETON_COUNT }, (_, i) => (
                <PropertyCardSkeleton key={i} />
              ))}
            </div>
          ) : searchQuery.isError ? (
            <EmptyState
              icon={CircleAlert}
              title="No pudimos cargar los resultados"
              description="Ocurrió un error al buscar. Revisa tu conexión e inténtalo de nuevo."
              action={
                <Button type="button" onClick={() => void searchQuery.refetch()}>
                  <RotateCcw aria-hidden />
                  Reintentar
                </Button>
              }
            />
          ) : results.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title="Sin resultados"
              description="No encontramos inmuebles con esos filtros. Prueba ampliar el precio, el radio o quitar algunos filtros."
              action={
                activeCount > 0 ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setFilters(DEFAULT_SEARCH_FILTERS)}
                  >
                    Limpiar filtros
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div
              className={cn(
                'grid gap-4 transition-opacity sm:grid-cols-2',
                searchQuery.isFetching && 'opacity-60',
              )}
            >
              {results.map((property) => (
                <PropertyCard
                  key={property.id}
                  property={property}
                  coverPath={photosQuery.data?.[property.id]?.[0]?.storage_path}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Mapa: sticky a la derecha en desktop, vista alterna en móvil */}
      <aside
        className={cn(
          'lg:sticky lg:top-16 lg:block lg:h-[calc(100dvh-4rem)] lg:w-[45%] lg:p-0',
          viewMode === 'map' ? 'block h-[calc(100dvh-9rem)] px-4 pt-4' : 'hidden',
        )}
      >
        <SearchMap
          results={results}
          university={selectedUniversity}
          radiusKm={filters.radiusKm}
          className="lg:rounded-none"
        />
      </aside>

      {/* Alternar lista/mapa en móvil */}
      <Button
        type="button"
        size="lg"
        onClick={() => setViewMode(viewMode === 'list' ? 'map' : 'list')}
        className="fixed bottom-24 left-1/2 z-40 -translate-x-1/2 rounded-full shadow-lg lg:hidden"
      >
        {viewMode === 'list' ? <MapIcon aria-hidden /> : <ListIcon aria-hidden />}
        {viewMode === 'list' ? 'Ver mapa' : 'Ver lista'}
      </Button>
    </div>
  )
}
