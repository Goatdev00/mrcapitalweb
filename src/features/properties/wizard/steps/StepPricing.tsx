import { useFormContext } from 'react-hook-form'
import type { z } from 'zod'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SERVICES, SERVICE_OTHER_VALUE } from '@/config/constants'
import { formatCOP } from '@/lib/format'
import type { propertyWizardSchema } from '@/schemas/property.schema'
import { CheckboxGroupField } from './StepRules'

type WizardFormValues = z.input<typeof propertyWizardSchema>

/** Fecha local de hoy en formato YYYY-MM-DD (para el min del input date) */
function todayIso(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

/** Paso 3 — Canon, depósito opcional, disponibilidad y servicios incluidos */
export function StepPricing() {
  const form = useFormContext<WizardFormValues>()
  const { errors } = form.formState
  const priceCop = form.watch('priceCop')
  const depositCop = form.watch('depositCop')
  const wantsDeposit = depositCop !== null
  const includesOtherService = (form.watch('servicesIncluded') ?? []).includes(SERVICE_OTHER_VALUE)

  return (
    <section className="space-y-6" aria-labelledby="step-pricing-title">
      <div>
        <h2 id="step-pricing-title" className="text-lg font-semibold">
          Precio y condiciones
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Define el canon mensual y desde cuándo está disponible el inmueble.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="priceCop">Canon mensual (COP)</Label>
        <Input
          id="priceCop"
          type="number"
          inputMode="numeric"
          min={100000}
          step={10000}
          placeholder="Ej: 1200000"
          aria-invalid={Boolean(errors.priceCop)}
          aria-describedby="priceCop-formatted"
          {...form.register('priceCop', { valueAsNumber: true })}
        />
        <p id="priceCop-formatted" className="text-sm text-muted-foreground">
          {Number.isFinite(priceCop)
            ? `${formatCOP(priceCop)} al mes`
            : 'Escribe el valor en pesos colombianos'}
        </p>
        {errors.priceCop ? (
          <p className="text-sm text-destructive" role="alert">
            {errors.priceCop.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Checkbox
            id="wants-deposit"
            checked={wantsDeposit}
            onCheckedChange={(checked) => {
              if (checked === true) {
                form.setValue('depositCop', Number.NaN, { shouldDirty: true })
              } else {
                form.setValue('depositCop', null, { shouldValidate: true, shouldDirty: true })
              }
            }}
          />
          <Label htmlFor="wants-deposit">Pedir depósito</Label>
        </div>

        {wantsDeposit ? (
          <div className="space-y-2">
            <Label htmlFor="depositCop">Valor del depósito (COP)</Label>
            <Input
              id="depositCop"
              type="number"
              inputMode="numeric"
              min={0}
              step={10000}
              placeholder="Ej: 1200000"
              aria-invalid={Boolean(errors.depositCop)}
              aria-describedby="depositCop-formatted"
              {...form.register('depositCop', { valueAsNumber: true })}
            />
            <p id="depositCop-formatted" className="text-sm text-muted-foreground">
              {typeof depositCop === 'number' && Number.isFinite(depositCop)
                ? `${formatCOP(depositCop)} de depósito`
                : 'Escribe el valor en pesos colombianos'}
            </p>
            {errors.depositCop ? (
              <p className="text-sm text-destructive" role="alert">
                {errors.depositCop.message}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor="availableFrom">Disponible desde</Label>
        <Input
          id="availableFrom"
          type="date"
          min={todayIso()}
          className="w-fit"
          aria-invalid={Boolean(errors.availableFrom)}
          {...form.register('availableFrom')}
        />
        {errors.availableFrom ? (
          <p className="text-sm text-destructive" role="alert">
            {errors.availableFrom.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-3">
        <CheckboxGroupField
          name="servicesIncluded"
          legend="Servicios incluidos en el canon"
          description="Marca los servicios que el estudiante no tendrá que pagar aparte."
          options={SERVICES}
        />

        {includesOtherService ? (
          <div className="space-y-2">
            <Label htmlFor="servicesOther">¿Qué otro servicio se incluye?</Label>
            <Input
              id="servicesOther"
              maxLength={120}
              placeholder="Ej: Vigilancia privada"
              aria-invalid={Boolean(errors.servicesOther)}
              {...form.register('servicesOther')}
            />
            {errors.servicesOther ? (
              <p className="text-sm text-destructive" role="alert">
                {errors.servicesOther.message}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  )
}
