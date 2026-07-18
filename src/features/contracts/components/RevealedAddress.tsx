import maplibregl, { type Map as MapLibreMap } from 'maplibre-gl'
import { MapPin } from 'lucide-react'
import { BaseMap } from '@/components/map/BaseMap'
import { Skeleton } from '@/components/ui/skeleton'
import { useRevealedProperty } from '@/features/contracts/hooks'

/** Pin dorado (#EFB810, la joya de marca): MapLibre no resuelve variables CSS.
 * El punto exacto revelado merece el acento premium. */
const PIN_COLOR = '#EFB810'

interface RevealedAddressProps {
  propertyId: string
  /** true solo cuando el estado del contrato habilita el revelado */
  enabled: boolean
}

/**
 * Dirección exacta del inmueble revelada por un contrato aceptado. La RLS es
 * la autoridad: si el contrato no lo permite, la consulta devuelve null y no
 * se muestra nada. Esta es la ÚNICA vista con pin exacto en el mapa.
 */
export function RevealedAddress({ propertyId, enabled }: RevealedAddressProps) {
  const { data, isPending } = useRevealedProperty(propertyId, enabled)

  if (!enabled) return null

  if (isPending) {
    return (
      <div aria-hidden className="space-y-2">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </div>
    )
  }

  // RLS negó el acceso (o el estado cambió en una carrera): no mostrar nada
  if (!data) return null

  function handleMapReady(map: MapLibreMap) {
    if (!data) return
    const marker = new maplibregl.Marker({ color: PIN_COLOR })
    marker.setLngLat([data.lng, data.lat]).addTo(map)
  }

  return (
    <section aria-label="Dirección exacta revelada" className="rounded-xl bg-accent p-4">
      <div className="flex items-start gap-2.5">
        <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">Dirección exacta revelada</h3>
          <p className="mt-0.5 text-sm">{data.address_private}</p>
          <p className="text-sm text-muted-foreground">
            {data.neighborhood}, {data.locality}
          </p>
        </div>
      </div>
      <div className="mt-3">
        <BaseMap
          className="h-40"
          center={{ lat: data.lat, lng: data.lng }}
          zoom={16}
          interactive={false}
          onMapReady={handleMapReady}
          aria-label={`Mapa con la ubicación exacta de ${data.title}`}
        />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Comparte esta dirección solo con quienes te acompañen a la visita.
      </p>
    </section>
  )
}
