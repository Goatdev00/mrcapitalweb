import type { Map as MapLibreMap } from 'maplibre-gl'
import { Lock } from 'lucide-react'
import { BaseMap } from '@/components/map/BaseMap'
import { circlePolygon } from '@/lib/geo'

/** Espejo hex de --primary (verde bosque): MapLibre no resuelve variables CSS */
const ZONE_COLOR = '#16483A'
const ZONE_RADIUS_METERS = 150

interface ZoneMapProps {
  lat: number
  lng: number
  className?: string
}

/**
 * Mapa de zona aproximada del inmueble: un círculo de 150 m (≈ 2 cuadras en
 * Bogotá) alrededor del punto difuminado (lat/lng_approx), sin marcador
 * puntual, para no revelar la dirección exacta.
 */
export function ZoneMap({ lat, lng, className }: ZoneMapProps) {
  function handleMapReady(map: MapLibreMap) {
    map.addSource('zona', {
      type: 'geojson',
      data: circlePolygon(lat, lng, ZONE_RADIUS_METERS),
    })
    map.addLayer({
      id: 'zona-fill',
      type: 'fill',
      source: 'zona',
      paint: { 'fill-color': ZONE_COLOR, 'fill-opacity': 0.15 },
    })
    map.addLayer({
      id: 'zona-line',
      type: 'line',
      source: 'zona',
      paint: { 'line-color': ZONE_COLOR, 'line-width': 2 },
    })
  }

  return (
    <div className={className}>
      <div className="h-64 sm:h-80">
        <BaseMap
          center={{ lat, lng }}
          zoom={14}
          onMapReady={handleMapReady}
          aria-label="Mapa de la zona aproximada del inmueble"
        />
      </div>
      <p className="mt-3 flex items-start gap-2 text-sm text-muted-foreground">
        <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          Ubicación aproximada (a unas 2 cuadras a la redonda). La dirección exacta se comparte
          cuando el arrendador acepta un contrato contigo.
        </span>
      </p>
    </div>
  )
}
