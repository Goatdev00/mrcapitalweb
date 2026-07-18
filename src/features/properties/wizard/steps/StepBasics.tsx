import { useRef, type KeyboardEvent } from 'react'
import { useFormContext } from 'react-hook-form'
import type { z } from 'zod'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { PROPERTY_TYPE_LABELS } from '@/config/constants'
import { cn } from '@/lib/utils'
import type { propertyWizardSchema } from '@/schemas/property.schema'
import type { PropertyType } from '@/types/domain'

type WizardFormValues = z.input<typeof propertyWizardSchema>

const PROPERTY_TYPES: ReadonlyArray<PropertyType> = ['habitacion', 'apartaestudio', 'apartamento']

/** Paso 1 — Título, descripción y tipo de inmueble */
export function StepBasics() {
  const form = useFormContext<WizardFormValues>()
  const { errors } = form.formState
  const selectedType = form.watch('propertyType')
  const description = form.watch('description')
  const typeRefs = useRef<Array<HTMLButtonElement | null>>([])

  // Roving tabindex: solo la opción seleccionada (o la primera) entra por Tab
  const tabbableIndex = Math.max(0, PROPERTY_TYPES.indexOf(selectedType))

  function selectType(type: PropertyType) {
    form.setValue('propertyType', type, { shouldValidate: true, shouldDirty: true })
  }

  function handleTypeKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const delta =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0
    if (delta === 0) return
    event.preventDefault()
    const nextIndex = (index + delta + PROPERTY_TYPES.length) % PROPERTY_TYPES.length
    const nextType = PROPERTY_TYPES[nextIndex]
    if (!nextType) return
    selectType(nextType)
    typeRefs.current[nextIndex]?.focus()
  }

  return (
    <section className="space-y-6" aria-labelledby="step-basics-title">
      <div>
        <h2 id="step-basics-title" className="text-lg font-semibold">
          Datos básicos
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Cuéntales a los estudiantes qué ofreces y por qué es un buen lugar para vivir.
        </p>
      </div>

      <div className="space-y-2">
        <p id="property-type-label" className="text-sm leading-none font-medium">
          Tipo de inmueble
        </p>
        <div
          role="radiogroup"
          aria-labelledby="property-type-label"
          aria-describedby={errors.propertyType ? 'property-type-error' : undefined}
          className="grid gap-3 sm:grid-cols-3"
        >
          {PROPERTY_TYPES.map((type, index) => (
            <button
              key={type}
              ref={(element) => {
                typeRefs.current[index] = element
              }}
              type="button"
              role="radio"
              aria-checked={selectedType === type}
              tabIndex={index === tabbableIndex ? 0 : -1}
              onClick={() => selectType(type)}
              onKeyDown={(event) => handleTypeKeyDown(event, index)}
              className={cn(
                'rounded-xl border p-4 text-left text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                selectedType === type
                  ? 'border-primary bg-primary/5 text-primary'
                  : 'bg-card hover:border-primary/40',
              )}
            >
              {PROPERTY_TYPE_LABELS[type]}
            </button>
          ))}
        </div>
        {errors.propertyType ? (
          <p id="property-type-error" className="text-sm text-destructive" role="alert">
            {errors.propertyType.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor="title">Título de la publicación</Label>
        <Input
          id="title"
          maxLength={120}
          placeholder="Ej: Habitación amoblada cerca a la Javeriana"
          aria-invalid={Boolean(errors.title)}
          {...form.register('title')}
        />
        {errors.title ? (
          <p className="text-sm text-destructive" role="alert">
            {errors.title.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="description">Descripción</Label>
          <span className="text-xs text-muted-foreground" aria-hidden>
            {description.length}/5000
          </span>
        </div>
        <Textarea
          id="description"
          rows={6}
          maxLength={5000}
          className="min-h-36"
          placeholder="Describe el espacio, el entorno, el transporte cercano y qué incluye el arriendo…"
          aria-invalid={Boolean(errors.description)}
          {...form.register('description')}
        />
        {errors.description ? (
          <p className="text-sm text-destructive" role="alert">
            {errors.description.message}
          </p>
        ) : null}
      </div>
    </section>
  )
}
