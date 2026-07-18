/** Utilidades geográficas sin dependencias (el mapa solo pinta GeoJSON) */
import type { Feature, Polygon } from 'geojson'

export const BOGOTA_CENTER = { lat: 4.6486, lng: -74.0817 }
export const BOGOTA_DEFAULT_ZOOM = 11.5

/** Distancia haversine en km — espejo de public.haversine_km (migración 200) */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = (deg: number) => (deg * Math.PI) / 180
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(a))
}

/**
 * Polígono circular (GeoJSON) de radio en metros alrededor de un punto.
 * Se usa para pintar la "zona aproximada" de un inmueble sin revelar el
 * punto exacto, y el radio de búsqueda alrededor de una universidad.
 */
export function circlePolygon(
  lat: number,
  lng: number,
  radiusMeters: number,
  points = 64,
): Feature<Polygon> {
  const coords: [number, number][] = []
  const earthRadius = 6371000
  const latRad = (lat * Math.PI) / 180
  for (let i = 0; i <= points; i++) {
    const angle = (i / points) * 2 * Math.PI
    const dLat = ((radiusMeters * Math.cos(angle)) / earthRadius) * (180 / Math.PI)
    const dLng =
      ((radiusMeters * Math.sin(angle)) / (earthRadius * Math.cos(latRad))) * (180 / Math.PI)
    coords.push([lng + dLng, lat + dLat])
  }
  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: [coords] },
  }
}

/** Bounds [oeste, sur, este, norte] que contienen todos los puntos dados */
export function boundsOf(
  points: Array<{ lat: number; lng: number }>,
): [number, number, number, number] | null {
  if (points.length === 0) return null
  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity
  for (const p of points) {
    west = Math.min(west, p.lng)
    south = Math.min(south, p.lat)
    east = Math.max(east, p.lng)
    north = Math.max(north, p.lat)
  }
  return [west, south, east, north]
}
