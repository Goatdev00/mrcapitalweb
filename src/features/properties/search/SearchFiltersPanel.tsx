import { useEffect, useRef, useState } from 'react'
import { ChevronDown, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { AMENITIES, LOCALIDADES, PROPERTY_TYPE_LABELS } from '@/config/constants'
import { useUniversities } from '@/hooks/useUniversities'
import { formatCOP } from '@/lib/format'
import { cn } from '@/lib/utils'
import { DEFAULT_SEARCH_FILTERS, type SearchFilters } from '@/schemas/property.schema'
import type { PropertyType } from '@/types/domain'
import { countActiveFilters } from './searchParams'
import { useDebouncedCallback } from './useSearchPageState'

const PROPERTY_TYPES = Object.keys(PROPERTY_TYPE_LABELS) as PropertyType[]

/** 'San Cristóbal' → 'san-cristobal' (ids válidos para htmlFor) */
function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\s+/g, '-')
    .toLowerCase()
}

/** Texto de un input numérico → entero positivo o null */
function parsePrice(text: string): number | null {
  const digits = text.replace(/\D/g, '')
  if (!digits) return null
  const value = Number(digits)
  return Number.isFinite(value) && value > 0 ? value : null
}

const UNIVERSITY_ANY = 'any'

interface SearchFiltersPanelProps {
  filters: SearchFilters
  onChange: (filters: SearchFilters) => void
  /** null mientras carga la búsqueda */
  resultCount: number | null
  className?: string
}

export function SearchFiltersPanel({
  filters,
  onChange,
  resultCount,
  className,
}: SearchFiltersPanelProps) {
  const universitiesQuery = useUniversities()
  const activeCount = countActiveFilters(filters)

  // Refs para que el commit debounced use siempre los filtros vigentes
  const filtersRef = useRef(filters)
  const onChangeRef = useRef(onChange)
  useEffect(() => {
    filtersRef.current = filters
    onChangeRef.current = onChange
  }, [filters, onChange])

  // ── Precio (estado local + debounce 400 ms hacia la URL) ──────────────────
  const [minText, setMinText] = useState(filters.minPrice !== null ? String(filters.minPrice) : '')
  const [maxText, setMaxText] = useState(filters.maxPrice !== null ? String(filters.maxPrice) : '')
  useEffect(() => {
    setMinText(filters.minPrice !== null ? String(filters.minPrice) : '')
  }, [filters.minPrice])
  useEffect(() => {
    setMaxText(filters.maxPrice !== null ? String(filters.maxPrice) : '')
  }, [filters.maxPrice])

  const commitPrices = useDebouncedCallback((min: number | null, max: number | null) => {
    onChangeRef.current({ ...filtersRef.current, minPrice: min, maxPrice: max })
  }, 400)

  // Un reset externo de precios (p. ej. "Limpiar filtros" desde la página) no
  // debe ser revivido por un commit debounced pendiente.
  useEffect(() => {
    if (filters.minPrice === null && filters.maxPrice === null) commitPrices.cancel()
  }, [filters.minPrice, filters.maxPrice, commitPrices])

  // ── Radio (estado local mientras se arrastra; commit al soltar) ───────────
  const [radiusLocal, setRadiusLocal] = useState(filters.radiusKm)
  useEffect(() => {
    setRadiusLocal(filters.radiusKm)
  }, [filters.radiusKm])

  function toggleLocality(locality: SearchFilters['localities'][number], checked: boolean) {
    onChange({
      ...filters,
      localities: checked
        ? [...filters.localities, locality]
        : filters.localities.filter((l) => l !== locality),
    })
  }

  function toggleType(type: PropertyType) {
    const active = filters.types.includes(type)
    onChange({
      ...filters,
      types: active ? filters.types.filter((t) => t !== type) : [...filters.types, type],
    })
  }

  function toggleAmenity(amenity: string, checked: boolean) {
    onChange({
      ...filters,
      amenities: checked
        ? [...filters.amenities, amenity]
        : filters.amenities.filter((a) => a !== amenity),
    })
  }

  const minParsed = parsePrice(minText)
  const maxParsed = parsePrice(maxText)

  return (
    <section aria-label="Filtros de búsqueda" className={cn('space-y-5', className)}>
      {/* Contador + limpiar */}
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium" aria-live="polite">
          {resultCount === null
            ? 'Buscando…'
            : resultCount === 1
              ? '1 inmueble'
              : `${resultCount} inmuebles`}
        </p>
        {activeCount > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              commitPrices.cancel()
              onChange(DEFAULT_SEARCH_FILTERS)
            }}
          >
            <X aria-hidden />
            Limpiar filtros
          </Button>
        ) : null}
      </div>

      {/* Precio */}
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Precio mensual (COP)</legend>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label htmlFor="filtro-precio-min" className="text-xs text-muted-foreground">
              Mínimo
            </Label>
            <Input
              id="filtro-precio-min"
              type="number"
              inputMode="numeric"
              min={0}
              step={50000}
              placeholder="500.000"
              value={minText}
              onChange={(e) => {
                setMinText(e.target.value)
                commitPrices(parsePrice(e.target.value), parsePrice(maxText))
              }}
            />
            <p className="min-h-4 text-xs text-muted-foreground">
              {minParsed !== null ? formatCOP(minParsed) : ' '}
            </p>
          </div>
          <div className="space-y-1">
            <Label htmlFor="filtro-precio-max" className="text-xs text-muted-foreground">
              Máximo
            </Label>
            <Input
              id="filtro-precio-max"
              type="number"
              inputMode="numeric"
              min={0}
              step={50000}
              placeholder="2.000.000"
              value={maxText}
              onChange={(e) => {
                setMaxText(e.target.value)
                commitPrices(parsePrice(minText), parsePrice(e.target.value))
              }}
            />
            <p className="min-h-4 text-xs text-muted-foreground">
              {maxParsed !== null ? formatCOP(maxParsed) : ' '}
            </p>
          </div>
        </div>
      </fieldset>

      {/* Localidades */}
      <div className="space-y-2">
        <p id="filtro-localidades-label" className="text-sm font-medium">
          Localidades
        </p>
        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              aria-labelledby="filtro-localidades-label"
              className="w-full justify-between font-normal"
            >
              <span className="truncate">
                {filters.localities.length === 0
                  ? 'Todas las localidades'
                  : filters.localities.length === 1
                    ? filters.localities[0]
                    : `${filters.localities.length} localidades`}
              </span>
              <ChevronDown className="opacity-60" aria-hidden />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="max-h-72 w-64 overflow-y-auto p-3">
            <ul className="space-y-1">
              {LOCALIDADES.map((locality) => {
                const id = `filtro-loc-${slugify(locality)}`
                return (
                  <li key={locality} className="flex items-center gap-2 py-0.5">
                    <Checkbox
                      id={id}
                      checked={filters.localities.includes(locality)}
                      onCheckedChange={(checked) => toggleLocality(locality, checked === true)}
                    />
                    <Label htmlFor={id} className="font-normal">
                      {locality}
                    </Label>
                  </li>
                )
              })}
            </ul>
          </PopoverContent>
        </Popover>
      </div>

      {/* Tipo de inmueble */}
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Tipo de inmueble</legend>
        <div className="flex flex-wrap gap-2">
          {PROPERTY_TYPES.map((type) => {
            const active = filters.types.includes(type)
            return (
              <button
                key={type}
                type="button"
                aria-pressed={active}
                onClick={() => toggleType(type)}
                className={cn(
                  'rounded-full border px-3 py-1.5 text-sm transition-colors',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-input bg-background hover:bg-muted',
                )}
              >
                {PROPERTY_TYPE_LABELS[type]}
              </button>
            )
          })}
        </div>
      </fieldset>

      {/* Universidad + radio */}
      <div className="space-y-2">
        <Label htmlFor="filtro-universidad" className="text-sm font-medium">
          Cerca de una universidad
        </Label>
        <Select
          value={filters.universityId ?? UNIVERSITY_ANY}
          onValueChange={(value) =>
            onChange({
              ...filters,
              universityId: value === UNIVERSITY_ANY ? null : value,
            })
          }
        >
          <SelectTrigger id="filtro-universidad" className="w-full">
            <SelectValue placeholder="Cualquier universidad" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={UNIVERSITY_ANY}>Cualquier universidad</SelectItem>
            {(universitiesQuery.data ?? []).map((u) => (
              <SelectItem key={u.id} value={u.id}>
                {u.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {filters.universityId ? (
          <div className="space-y-2 pt-1">
            <p className="text-xs text-muted-foreground" aria-hidden>
              Radio de búsqueda: {radiusLocal.toLocaleString('es-CO')} km
            </p>
            <Slider
              min={0.5}
              max={15}
              step={0.5}
              value={[radiusLocal]}
              onValueChange={(value) => setRadiusLocal(value[0] ?? radiusLocal)}
              onValueCommit={(value) => {
                const km = value[0]
                if (km !== undefined) onChange({ ...filters, radiusKm: km })
              }}
              aria-label="Radio de búsqueda en kilómetros"
            />
          </div>
        ) : null}
      </div>

      {/* Amenities */}
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Comodidades</legend>
        <div className="grid grid-cols-1 gap-x-3 gap-y-1.5 sm:grid-cols-2">
          {AMENITIES.map((amenity) => {
            const id = `filtro-amenity-${amenity.value}`
            return (
              <div key={amenity.value} className="flex items-center gap-2">
                <Checkbox
                  id={id}
                  checked={filters.amenities.includes(amenity.value)}
                  onCheckedChange={(checked) => toggleAmenity(amenity.value, checked === true)}
                />
                <Label htmlFor={id} className="font-normal">
                  {amenity.label}
                </Label>
              </div>
            )
          })}
        </div>
      </fieldset>

      {/* Disponibilidad */}
      <div className="space-y-2">
        <Label htmlFor="filtro-disponible" className="text-sm font-medium">
          Disponible antes de
        </Label>
        <Input
          id="filtro-disponible"
          type="date"
          value={filters.availableBefore ?? ''}
          onChange={(e) => onChange({ ...filters, availableBefore: e.target.value || null })}
        />
      </div>
    </section>
  )
}
