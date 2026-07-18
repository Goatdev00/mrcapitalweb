import { useFormContext } from 'react-hook-form'
import { CalendarDays, Lock, MapPin } from 'lucide-react'
import type { z } from 'zod'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import {
  AMENITIES,
  HOUSE_RULES,
  PROPERTY_TYPE_LABELS,
  SERVICES,
  SERVICE_OTHER_VALUE,
} from '@/config/constants'
import { formatCOP, formatDateLong } from '@/lib/format'
import { photoUrl } from '@/lib/storage'
import type { propertyWizardSchema } from '@/schemas/property.schema'
import type { PropertyPhoto } from '@/types/domain'

type WizardFormValues = z.input<typeof propertyWizardSchema>

interface StepPreviewProps {
  photos: PropertyPhoto[]
  /** true cuando se edita un inmueble que ya está publicado */
  wasActive: boolean
}

interface ChecklistOption {
  readonly value: string
  readonly label: string
}

function labelsFrom(
  options: ReadonlyArray<ChecklistOption>,
  selected: ReadonlyArray<string>,
): string[] {
  return selected.map((value) => options.find((option) => option.value === value)?.label ?? value)
}

/** Paso 6 — Resumen fiel de la publicación antes de guardar o publicar */
export function StepPreview({ photos, wasActive }: StepPreviewProps) {
  const form = useFormContext<WizardFormValues>()
  const values = form.watch()
  const cover = photos[0]
  const propertyType = values.propertyType

  const servicesSelected = values.servicesIncluded ?? []
  const includesOther = servicesSelected.includes(SERVICE_OTHER_VALUE)
  const servicesOtherText = (values.servicesOther ?? '').trim()
  // 'Otros' se muestra con su texto libre; el resto con su etiqueta normal
  const serviceItems = labelsFrom(
    SERVICES,
    servicesSelected.filter((value) => value !== SERVICE_OTHER_VALUE),
  )
  if (includesOther) {
    serviceItems.push(servicesOtherText ? `Otros: ${servicesOtherText}` : 'Otros')
  }

  const unitDetails = (values.unitDetails ?? '').trim()

  const chipGroups = [
    { title: 'Servicios incluidos', items: serviceItems },
    { title: 'Comodidades', items: labelsFrom(AMENITIES, values.amenities ?? []) },
    { title: 'Reglas de la casa', items: labelsFrom(HOUSE_RULES, values.rules ?? []) },
  ]

  return (
    <section className="space-y-6" aria-labelledby="step-preview-title">
      <div>
        <h2 id="step-preview-title" className="text-lg font-semibold">
          Vista previa
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Así verán los estudiantes tu publicación. Revisa que todo esté correcto.
        </p>
      </div>

      {photos.length === 0 ? (
        <div
          className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground"
          role="note"
        >
          Aún no has subido fotos: necesitas al menos 1 para publicar. Vuelve al paso de fotos para
          agregarlas.
        </div>
      ) : null}

      <article className="overflow-hidden rounded-2xl border bg-card">
        <div className="aspect-[16/9] w-full bg-muted">
          {cover ? (
            <img
              src={photoUrl(cover.storage_path)}
              alt={`Foto principal de ${values.title}`}
              className="size-full object-cover"
            />
          ) : (
            <div className="flex size-full items-center justify-center text-sm text-muted-foreground">
              Sin fotos aún
            </div>
          )}
        </div>

        <div className="space-y-4 p-4 sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            {propertyType ? (
              <Badge variant="secondary">{PROPERTY_TYPE_LABELS[propertyType]}</Badge>
            ) : null}
            <span className="flex items-center gap-1 text-sm text-muted-foreground">
              <MapPin className="size-3.5" aria-hidden />
              {values.neighborhood}, {values.locality}
            </span>
          </div>

          <div>
            <h3 className="text-xl font-semibold text-balance">{values.title}</h3>
            <p className="mt-1 text-2xl font-bold text-primary">
              {Number.isFinite(values.priceCop) ? formatCOP(values.priceCop) : '—'}
              <span className="text-sm font-normal text-muted-foreground"> /mes</span>
            </p>
          </div>

          <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
            <span className="flex items-center gap-1">
              <CalendarDays className="size-3.5" aria-hidden />
              Disponible desde {values.availableFrom ? formatDateLong(values.availableFrom) : '—'}
            </span>
            <span>
              Depósito:{' '}
              {typeof values.depositCop === 'number' && Number.isFinite(values.depositCop)
                ? formatCOP(values.depositCop)
                : 'No se pide'}
            </span>
          </div>

          <Separator />

          <p className="text-sm whitespace-pre-line text-muted-foreground">{values.description}</p>

          {chipGroups.map((group) => (
            <div key={group.title}>
              <h4 className="text-sm font-medium">{group.title}</h4>
              {group.items.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {group.items.map((item) => (
                    <Badge key={item} variant="outline">
                      {item}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">Sin especificar</p>
              )}
            </div>
          ))}
        </div>
      </article>

      <section
        className="rounded-xl border border-dashed bg-muted/30 p-4"
        aria-labelledby="verification-data-title"
      >
        <div className="flex items-center gap-2">
          <Lock className="size-4 text-muted-foreground" aria-hidden />
          <h4 id="verification-data-title" className="text-sm font-medium">
            Datos de verificación (privados, no se publican)
          </h4>
        </div>
        <dl className="mt-3 space-y-1 text-sm">
          {unitDetails ? (
            <div className="flex flex-wrap gap-x-2">
              <dt className="text-muted-foreground">Detalles exactos:</dt>
              <dd>{unitDetails}</dd>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-x-2">
            <dt className="text-muted-foreground">Celular de contacto:</dt>
            <dd>{values.contactPhone || '—'}</dd>
          </div>
        </dl>
        <p className="mt-2 text-xs text-muted-foreground">
          Solo el equipo de MR CAPITAL ve estos datos para verificar la publicación.
        </p>
      </section>

      <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm" role="note">
        <span className="mr-1" aria-hidden>
          🔒
        </span>
        Recuerda: la dirección exacta y el punto preciso NUNCA se publican; solo se comparten al
        concretar un contrato.
      </div>

      <p className="text-sm text-muted-foreground">
        {wasActive
          ? 'Este inmueble ya está publicado: al guardar, los cambios serán visibles de inmediato.'
          : 'Al enviar a revisión, el equipo de MR CAPITAL revisará tu publicación antes de que sea visible para los estudiantes.'}
      </p>
    </section>
  )
}
