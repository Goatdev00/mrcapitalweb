import { useEffect, useRef } from 'react'
import maplibregl, { type Map as MapLibreMap, type StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { BOGOTA_CENTER, BOGOTA_DEFAULT_ZOOM } from '@/lib/geo'
import { cn } from '@/lib/utils'

/** Estilo raster con tiles de OpenStreetMap — sin API keys de pago */
export const OSM_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    },
  },
  layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
}

interface BaseMapProps {
  className?: string
  center?: { lat: number; lng: number }
  zoom?: number
  interactive?: boolean
  /**
   * Escape imperativo: el consumidor añade marcadores/capas/eventos aquí.
   * Se llama una única vez cuando el mapa terminó de cargar el estilo.
   */
  onMapReady?: (map: MapLibreMap) => void
  'aria-label'?: string
}

/**
 * Contenedor MapLibre compartido (búsqueda, selector de pin del wizard y
 * círculo de zona del detalle). Crea y destruye la instancia con el ciclo
 * de vida del componente; los props de cámara solo aplican al montar.
 */
export function BaseMap({
  className,
  center = BOGOTA_CENTER,
  zoom = BOGOTA_DEFAULT_ZOOM,
  interactive = true,
  onMapReady,
  'aria-label': ariaLabel = 'Mapa',
}: BaseMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const onReadyRef = useRef(onMapReady)
  onReadyRef.current = onMapReady

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const map = new maplibregl.Map({
      container,
      style: OSM_STYLE,
      center: [center.lng, center.lat],
      zoom,
      interactive,
      attributionControl: { compact: true },
    })
    if (interactive) {
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    }
    map.once('load', () => {
      onReadyRef.current?.(map)
    })

    return () => {
      map.remove()
    }
    // La cámara inicial es solo eso: inicial. No recreamos el mapa por cambios de props.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label={ariaLabel}
      className={cn('h-full w-full overflow-hidden rounded-xl', className)}
    />
  )
}
