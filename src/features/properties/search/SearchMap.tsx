import { useCallback, useEffect, useRef, useState } from 'react'
import maplibregl, { type Map as MapLibreMap } from 'maplibre-gl'
import { useNavigate } from 'react-router-dom'
import { BaseMap } from '@/components/map/BaseMap'
import { ROUTES } from '@/config/constants'
import { formatCOP } from '@/lib/format'
import { boundsOf, circlePolygon } from '@/lib/geo'
import { useUiStore } from '@/stores/ui.store'
import type { SearchResult, University } from '@/types/domain'

/**
 * Color primario del tema para las capas del mapa. MapLibre no entiende
 * oklch(), así que se usa el hex equivalente de --primary (verde bosque).
 */
const PRIMARY_HEX = '#16483A'

const RADIUS_SOURCE = 'search-radius'
const RADIUS_FILL_LAYER = 'search-radius-fill'
const RADIUS_LINE_LAYER = 'search-radius-line'

/** Ícono de birrete (lucide GraduationCap) para el marcador del campus */
const GRADUATION_CAP_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/></svg>'

/** 1250000 → "$1,2M" · 2000000 → "$2M" · 850000 → "$850 mil" */
export function compactPriceLabel(value: number): string {
  if (value >= 1_000_000) {
    const millions = (value / 1_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',')
    return `$${millions}M`
  }
  return `$${Math.round(value / 1000)} mil`
}

const BUBBLE_BASE_CLASS =
  'cursor-pointer rounded-full border border-border bg-card px-2.5 py-1 text-xs font-semibold ' +
  'text-foreground shadow-md transition will-change-transform ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

const BUBBLE_ACTIVE_CLASSES = ['bg-primary', 'text-primary-foreground', 'border-primary', 'scale-110']
const BUBBLE_INACTIVE_CLASSES = ['bg-card', 'text-foreground', 'border-border']

interface MarkerEntry {
  marker: maplibregl.Marker
  /** Burbuja interna: el escalado va aquí porque MapLibre pisa el transform del elemento raíz */
  bubble: HTMLButtonElement
}

interface SearchMapProps {
  results: SearchResult[]
  /** Universidad seleccionada en los filtros (pinta campus + círculo del radio) */
  university: University | null
  radiusKm: number
  className?: string
}

/**
 * Mapa de resultados: burbujas de precio gestionadas imperativamente sobre
 * BaseMap, sincronizadas con el hover de las tarjetas vía useUiStore.
 */
export function SearchMap({ results, university, radiusKm, className }: SearchMapProps) {
  const navigate = useNavigate()
  const navigateRef = useRef(navigate)
  useEffect(() => {
    navigateRef.current = navigate
  }, [navigate])

  const highlightedId = useUiStore((s) => s.highlightedPropertyId)
  const setHighlightedPropertyId = useUiStore((s) => s.setHighlightedPropertyId)

  const mapRef = useRef<MapLibreMap | null>(null)
  const markersRef = useRef<Map<string, MarkerEntry>>(new Map())
  const campusMarkerRef = useRef<maplibregl.Marker | null>(null)
  const boundsRef = useRef<[number, number, number, number] | null>(null)
  /** true mientras el contenedor está oculto (display:none en móvil) */
  const hiddenRef = useRef(false)
  const [ready, setReady] = useState(false)

  const handleMapReady = useCallback((map: MapLibreMap) => {
    mapRef.current = map
    // Si el mapa estaba oculto (vista lista en móvil) y se muestra, reencuadrar
    map.on('resize', () => {
      if (map.getCanvas().clientWidth === 0) {
        hiddenRef.current = true
        return
      }
      if (hiddenRef.current) {
        hiddenRef.current = false
        if (boundsRef.current) {
          map.fitBounds(boundsRef.current, { padding: 60, maxZoom: 15.5, duration: 0 })
        }
      }
    })
    setReady(true)
  }, [])

  // ── Reconciliar marcadores con los resultados ──────────────────────────────
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    const markers = markersRef.current
    const nextIds = new Set(results.map((r) => r.id))

    for (const [id, entry] of markers) {
      if (!nextIds.has(id)) {
        entry.marker.remove()
        markers.delete(id)
      }
    }

    for (const property of results) {
      const existing = markers.get(property.id)
      if (existing) {
        // Refrescar datos que pueden cambiar entre refetches
        existing.bubble.textContent = compactPriceLabel(property.price_cop)
        existing.bubble.setAttribute(
          'aria-label',
          `${property.title}, ${formatCOP(property.price_cop)} al mes. Ver detalle`,
        )
        existing.marker.setLngLat([property.lng_approx, property.lat_approx])
        continue
      }

      // Raíz plana para MapLibre (que le impone su transform inline) y
      // burbuja interna donde sí funcionan las clases de escala/color.
      const root = document.createElement('div')
      const bubble = document.createElement('button')
      bubble.type = 'button'
      bubble.className = BUBBLE_BASE_CLASS
      bubble.textContent = compactPriceLabel(property.price_cop)
      bubble.setAttribute(
        'aria-label',
        `${property.title}, ${formatCOP(property.price_cop)} al mes. Ver detalle`,
      )
      bubble.addEventListener('click', (event) => {
        event.stopPropagation()
        navigateRef.current(ROUTES.property(property.id))
      })
      bubble.addEventListener('mouseenter', () => setHighlightedPropertyId(property.id))
      bubble.addEventListener('mouseleave', () => setHighlightedPropertyId(null))
      bubble.addEventListener('focus', () => setHighlightedPropertyId(property.id))
      bubble.addEventListener('blur', () => setHighlightedPropertyId(null))
      root.appendChild(bubble)

      const marker = new maplibregl.Marker({ element: root })
        .setLngLat([property.lng_approx, property.lat_approx])
        .addTo(map)
      markers.set(property.id, { marker, bubble })
    }
  }, [results, ready, setHighlightedPropertyId])

  // ── Encuadre cuando cambian los resultados (o la universidad) ─────────────
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    const points = results.map((r) => ({ lat: r.lat_approx, lng: r.lng_approx }))
    if (university) points.push({ lat: university.lat, lng: university.lng })
    const bounds = boundsOf(points)
    if (!bounds) return
    boundsRef.current = bounds
    if (map.getCanvas().clientWidth === 0) {
      hiddenRef.current = true
      return
    }
    map.fitBounds(bounds, { padding: 60, maxZoom: 15.5, duration: 600 })
  }, [results, university, ready])

  // ── Resaltado tarjeta ↔ marcador ──────────────────────────────────────────
  useEffect(() => {
    for (const [id, entry] of markersRef.current) {
      const active = id === highlightedId
      for (const cls of BUBBLE_ACTIVE_CLASSES) entry.bubble.classList.toggle(cls, active)
      for (const cls of BUBBLE_INACTIVE_CLASSES) entry.bubble.classList.toggle(cls, !active)
      entry.marker.getElement().style.zIndex = active ? '30' : ''
    }
  }, [highlightedId, results, ready])

  // ── Círculo del radio + marcador del campus ───────────────────────────────
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return

    if (map.getLayer(RADIUS_LINE_LAYER)) map.removeLayer(RADIUS_LINE_LAYER)
    if (map.getLayer(RADIUS_FILL_LAYER)) map.removeLayer(RADIUS_FILL_LAYER)
    if (map.getSource(RADIUS_SOURCE)) map.removeSource(RADIUS_SOURCE)
    campusMarkerRef.current?.remove()
    campusMarkerRef.current = null

    if (!university) return

    map.addSource(RADIUS_SOURCE, {
      type: 'geojson',
      data: circlePolygon(university.lat, university.lng, radiusKm * 1000),
    })
    map.addLayer({
      id: RADIUS_FILL_LAYER,
      type: 'fill',
      source: RADIUS_SOURCE,
      paint: { 'fill-color': PRIMARY_HEX, 'fill-opacity': 0.12 },
    })
    map.addLayer({
      id: RADIUS_LINE_LAYER,
      type: 'line',
      source: RADIUS_SOURCE,
      paint: { 'line-color': PRIMARY_HEX, 'line-width': 1.5 },
    })

    const el = document.createElement('div')
    el.className =
      'flex size-9 items-center justify-center rounded-full border-2 border-background bg-gold text-gold-foreground shadow-lg'
    el.innerHTML = GRADUATION_CAP_SVG
    el.setAttribute('role', 'img')
    el.setAttribute('aria-label', `Campus de ${university.name}`)
    campusMarkerRef.current = new maplibregl.Marker({ element: el })
      .setLngLat([university.lng, university.lat])
      .addTo(map)
  }, [university, radiusKm, ready])

  // ── Limpieza al desmontar ─────────────────────────────────────────────────
  useEffect(() => {
    const markers = markersRef.current
    return () => {
      for (const entry of markers.values()) entry.marker.remove()
      markers.clear()
      campusMarkerRef.current?.remove()
      campusMarkerRef.current = null
      mapRef.current = null
    }
  }, [])

  return (
    <BaseMap
      className={className}
      onMapReady={handleMapReady}
      aria-label="Mapa de resultados de búsqueda"
    />
  )
}
