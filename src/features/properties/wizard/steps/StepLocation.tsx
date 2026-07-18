import { useCallback, useRef, useState } from 'react'
import { useFormContext } from 'react-hook-form'
import maplibregl, { type Map as MapLibreMap, type Marker } from 'maplibre-gl'
import { Lock, MapPin } from 'lucide-react'
import type { z } from 'zod'
import { BaseMap } from '@/components/map/BaseMap'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { LOCALIDADES } from '@/config/constants'
import type { propertyWizardSchema } from '@/schemas/property.schema'

type WizardFormValues = z.input<typeof propertyWizardSchema>

/** Paso 2 — Localidad, barrio, dirección privada y punto en el mapa */
export function StepLocation() {
  const form = useFormContext<WizardFormValues>()
  const { errors } = form.formState
  const markerRef = useRef<Marker | null>(null)
  const mapRef = useRef<MapLibreMap | null>(null)

  const locality = form.watch('locality')
  const lat = form.watch('lat')
  const lng = form.watch('lng')
  const hasPoint = Number.isFinite(lat) && Number.isFinite(lng)

  // Centro inicial del mapa: el punto ya guardado (edición) o Bogotá por defecto
  const [initialCenter] = useState<{ lat: number; lng: number } | null>(() => {
    const values = form.getValues()
    return Number.isFinite(values.lat) && Number.isFinite(values.lng)
      ? { lat: values.lat, lng: values.lng }
      : null
  })

  const setPoint = useCallback(
    (nextLat: number, nextLng: number) => {
      form.setValue('lat', nextLat, { shouldValidate: true, shouldDirty: true })
      form.setValue('lng', nextLng, { shouldValidate: true, shouldDirty: true })
    },
    [form],
  )

  const placeMarker = useCallback(
    (map: MapLibreMap, markerLat: number, markerLng: number) => {
      if (markerRef.current) {
        markerRef.current.setLngLat([markerLng, markerLat])
        return
      }
      const marker = new maplibregl.Marker({ draggable: true })
        .setLngLat([markerLng, markerLat])
        .addTo(map)
      marker.on('dragend', () => {
        const position = marker.getLngLat()
        setPoint(position.lat, position.lng)
      })
      markerRef.current = marker
    },
    [setPoint],
  )

  const handleMapReady = useCallback(
    (map: MapLibreMap) => {
      mapRef.current = map
      const values = form.getValues()
      if (Number.isFinite(values.lat) && Number.isFinite(values.lng)) {
        placeMarker(map, values.lat, values.lng)
      }
      map.on('click', (event) => {
        placeMarker(map, event.lngLat.lat, event.lngLat.lng)
        setPoint(event.lngLat.lat, event.lngLat.lng)
      })
    },
    [form, placeMarker, setPoint],
  )

  /** Alternativa accesible por teclado: panear el mapa (flechas) y fijar su centro */
  function handleUseMapCenter() {
    const map = mapRef.current
    if (!map) return
    const center = map.getCenter()
    placeMarker(map, center.lat, center.lng)
    setPoint(center.lat, center.lng)
  }

  function handleLocalityChange(value: string) {
    const match = LOCALIDADES.find((item) => item === value)
    if (match) {
      form.setValue('locality', match, { shouldValidate: true, shouldDirty: true })
    }
  }

  return (
    <section className="space-y-6" aria-labelledby="step-location-title">
      <div>
        <h2 id="step-location-title" className="text-lg font-semibold">
          Ubicación
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Los estudiantes solo verán la zona aproximada del inmueble.
        </p>
      </div>

      <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm" role="note">
        <span className="mr-1" aria-hidden>
          🔒
        </span>
        La dirección exacta y el punto preciso <strong>NUNCA</strong> se publican; solo se comparten
        al concretar un contrato.
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="locality">Localidad</Label>
          <Select value={locality ?? ''} onValueChange={handleLocalityChange}>
            <SelectTrigger id="locality" className="w-full" aria-invalid={Boolean(errors.locality)}>
              <SelectValue placeholder="Selecciona la localidad" />
            </SelectTrigger>
            <SelectContent>
              {LOCALIDADES.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {errors.locality ? (
            <p className="text-sm text-destructive" role="alert">
              {errors.locality.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="neighborhood">Barrio</Label>
          <Input
            id="neighborhood"
            maxLength={60}
            placeholder="Ej: Chapinero Alto"
            aria-invalid={Boolean(errors.neighborhood)}
            {...form.register('neighborhood')}
          />
          {errors.neighborhood ? (
            <p className="text-sm text-destructive" role="alert">
              {errors.neighborhood.message}
            </p>
          ) : null}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="addressPrivate">Dirección exacta (privada)</Label>
        <Input
          id="addressPrivate"
          maxLength={160}
          placeholder="Ej: Cra 7 # 45-21, apto 302"
          aria-invalid={Boolean(errors.addressPrivate)}
          {...form.register('addressPrivate')}
        />
        {errors.addressPrivate ? (
          <p className="text-sm text-destructive" role="alert">
            {errors.addressPrivate.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-4 rounded-xl border border-gold/40 bg-gold/5 p-4" role="group">
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Lock className="mt-0.5 size-4 shrink-0 text-gold-deep" aria-hidden />
          <span>
            Esta información es solo para el equipo de MR CAPITAL para verificar la publicación. No se
            muestra a los estudiantes.
          </span>
        </p>

        <div className="space-y-2">
          <Label htmlFor="unitDetails">
            Detalles exactos (# de apartamento, torre, interior…)
          </Label>
          <Input
            id="unitDetails"
            maxLength={120}
            placeholder="Ej: Torre 3, apto 502, interior 2"
            aria-invalid={Boolean(errors.unitDetails)}
            {...form.register('unitDetails')}
          />
          {errors.unitDetails ? (
            <p className="text-sm text-destructive" role="alert">
              {errors.unitDetails.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="contactPhone">Celular de contacto</Label>
          <Input
            id="contactPhone"
            type="tel"
            inputMode="numeric"
            maxLength={20}
            autoComplete="tel"
            placeholder="Ej: 300 123 4567"
            aria-invalid={Boolean(errors.contactPhone)}
            {...form.register('contactPhone')}
          />
          {errors.contactPhone ? (
            <p className="text-sm text-destructive" role="alert">
              {errors.contactPhone.message}
            </p>
          ) : null}
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-sm leading-none font-medium">Punto en el mapa</p>
        <p className="text-sm text-muted-foreground">
          Haz clic en el mapa para ubicar el inmueble. Puedes arrastrar el marcador para ajustar el
          punto.
        </p>
        <div className="h-72 overflow-hidden rounded-xl border sm:h-80">
          <BaseMap
            center={initialCenter ?? undefined}
            zoom={initialCenter ? 15 : undefined}
            onMapReady={handleMapReady}
            aria-label="Mapa para ubicar el punto del inmueble"
          />
        </div>
        <Button type="button" variant="outline" size="sm" onClick={handleUseMapCenter}>
          <MapPin aria-hidden />
          Usar el centro del mapa como ubicación
        </Button>
        {hasPoint ? (
          <p className="flex items-center gap-1 text-sm text-muted-foreground">
            <MapPin className="size-3.5 text-primary" aria-hidden />
            Punto seleccionado: {lat.toFixed(5)}, {lng.toFixed(5)}
          </p>
        ) : null}
        {errors.lat || errors.lng ? (
          <p className="text-sm text-destructive" role="alert">
            {errors.lat?.message ?? errors.lng?.message}
          </p>
        ) : null}
      </div>
    </section>
  )
}
