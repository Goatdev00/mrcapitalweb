import { useFormContext } from 'react-hook-form'
import type { z } from 'zod'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { AMENITIES, HOUSE_RULES } from '@/config/constants'
import type { propertyWizardSchema } from '@/schemas/property.schema'

type WizardFormValues = z.input<typeof propertyWizardSchema>

interface ChecklistOption {
  readonly value: string
  readonly label: string
}

interface CheckboxGroupFieldProps {
  name: 'servicesIncluded' | 'amenities' | 'rules'
  legend: string
  description?: string
  options: ReadonlyArray<ChecklistOption>
}

/**
 * Grupo de checkboxes ligado a un campo arreglo del wizard.
 * Compartido entre los pasos de precio (servicios) y reglas (amenities/reglas).
 */
export function CheckboxGroupField({ name, legend, description, options }: CheckboxGroupFieldProps) {
  const form = useFormContext<WizardFormValues>()
  const selected = form.watch(name) ?? []

  function toggle(value: string, checked: boolean) {
    const next = checked ? [...selected, value] : selected.filter((item) => item !== value)
    form.setValue(name, next, { shouldDirty: true })
  }

  return (
    <fieldset>
      <legend className="text-sm leading-none font-medium">{legend}</legend>
      {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      <div className="mt-3 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
        {options.map((option) => {
          const id = `${name}-${option.value}`
          return (
            <div
              key={option.value}
              className="flex items-center gap-2 rounded-lg border p-3 transition-colors has-data-[state=checked]:border-primary/50 has-data-[state=checked]:bg-primary/5"
            >
              <Checkbox
                id={id}
                checked={selected.includes(option.value)}
                onCheckedChange={(checked) => toggle(option.value, checked === true)}
              />
              <Label htmlFor={id} className="flex-1 cursor-pointer font-normal">
                {option.label}
              </Label>
            </div>
          )
        })}
      </div>
    </fieldset>
  )
}

/** Paso 4 — Comodidades y reglas de la casa */
export function StepRules() {
  return (
    <section className="space-y-8" aria-labelledby="step-rules-title">
      <div>
        <h2 id="step-rules-title" className="text-lg font-semibold">
          Comodidades y reglas
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Marca lo que aplica: ayuda a que tu inmueble aparezca en más búsquedas.
        </p>
      </div>

      <CheckboxGroupField name="amenities" legend="Comodidades" options={AMENITIES} />
      <CheckboxGroupField name="rules" legend="Reglas de la casa" options={HOUSE_RULES} />
    </section>
  )
}
