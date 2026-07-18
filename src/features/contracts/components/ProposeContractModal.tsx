import { useEffect, useRef } from 'react'
import type { KeyboardEvent } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CONTRACT_DURATIONS } from '@/config/constants'
import { useProposeContract } from '@/features/contracts/hooks'
import { formatCOP } from '@/lib/format'
import { cn } from '@/lib/utils'
import { contractProposalSchema, proposalCommission, todayISO } from '@/schemas/contract.schema'
import type { ContractProposalInput } from '@/schemas/contract.schema'
import { PRICE_MAX_COP, PRICE_MIN_COP } from '@/schemas/property.schema'
import type { Conversation } from '@/types/domain'

const ARROW_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']

interface ProposeContractModalProps {
  conversation: Conversation
  /** Precio publicado del inmueble para prellenar el canon */
  defaultRentCop: number | undefined
  open: boolean
  onOpenChange: (open: boolean) => void
  /**
   * Destino del foco al cerrar. Útil cuando el botón disparador puede quedar
   * disabled (p. ej. tras enviar la propuesta) y el foco caería a <body>.
   */
  onCloseAutoFocus?: (event: Event) => void
}

/**
 * Modal del arrendador para proponer un contrato desde el hilo del chat.
 * Solo lo abre el arrendador: la comisión de la plataforma se calcula en vivo
 * y se muestra aquí (nunca se expone al estudiante).
 */
export function ProposeContractModal({
  conversation,
  defaultRentCop,
  open,
  onOpenChange,
  onCloseAutoFocus,
}: ProposeContractModalProps) {
  const proposeMutation = useProposeContract()
  const durationRefs = useRef<Array<HTMLButtonElement | null>>([])
  const prevOpenRef = useRef(false)

  const form = useForm<ContractProposalInput>({
    resolver: zodResolver(contractProposalSchema),
    mode: 'onTouched',
    defaultValues: {
      monthlyRentCop: defaultRentCop ?? Number.NaN,
      durationMonths: 6,
      startDate: todayISO(),
    },
  })
  const { errors } = form.formState

  // Reset SOLO al pasar de cerrado a abierto: se parte del precio publicado y
  // de hoy. Si la bandeja entrega defaultRentCop tarde con el modal ya abierto,
  // solo se prellena el canon cuando el arrendador aún no lo ha editado.
  useEffect(() => {
    const wasOpen = prevOpenRef.current
    prevOpenRef.current = open
    if (!open) return
    if (!wasOpen) {
      form.reset({
        monthlyRentCop: defaultRentCop ?? Number.NaN,
        durationMonths: 6,
        startDate: todayISO(),
      })
      return
    }
    if (defaultRentCop !== undefined && !form.getFieldState('monthlyRentCop').isDirty) {
      form.resetField('monthlyRentCop', { defaultValue: defaultRentCop })
    }
  }, [open, defaultRentCop, form])

  const monthlyRentCop = form.watch('monthlyRentCop')
  const durationMonths = form.watch('durationMonths')
  const rentIsValid = Number.isFinite(monthlyRentCop) && monthlyRentCop > 0
  // La comisión solo se calcula para canones dentro del rango permitido:
  // fuera de él el valor sería engañoso (el servidor lo rechazaría)
  const rentInRange =
    rentIsValid && monthlyRentCop >= PRICE_MIN_COP && monthlyRentCop <= PRICE_MAX_COP
  const commission = rentInRange ? proposalCommission({ monthlyRentCop, durationMonths }) : null

  const selectDuration = (index: number, focus: boolean) => {
    const option = CONTRACT_DURATIONS[index]
    if (!option) return
    form.setValue('durationMonths', option.months, { shouldValidate: true, shouldDirty: true })
    if (focus) durationRefs.current[index]?.focus()
  }

  const handleDurationKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!ARROW_KEYS.includes(event.key)) return
    event.preventDefault()
    selectDuration((index + 1) % CONTRACT_DURATIONS.length, true)
  }

  const onSubmit = (input: ContractProposalInput) => {
    proposeMutation.mutate(
      { conversation, input },
      { onSuccess: () => onOpenChange(false) },
    )
  }

  return (
    // Mientras la propuesta se envía, el modal no se puede cerrar (ni con
    // Escape, ni clicando fuera, ni con la X): se perdería el feedback.
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!proposeMutation.isPending) onOpenChange(next)
      }}
    >
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-md"
        onCloseAutoFocus={onCloseAutoFocus}
        onEscapeKeyDown={(event) => {
          if (proposeMutation.isPending) event.preventDefault()
        }}
        onInteractOutside={(event) => {
          if (proposeMutation.isPending) event.preventDefault()
        }}
      >
        <DialogHeader>
          <DialogTitle>Proponer contrato</DialogTitle>
          <DialogDescription>
            Define las condiciones del arriendo. El estudiante podrá aceptarlas o rechazarlas desde
            el chat.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
          className="space-y-5"
          noValidate
        >
          <div className="space-y-2">
            <Label htmlFor="proposal-rent">Canon mensual (COP)</Label>
            <Input
              id="proposal-rent"
              type="number"
              inputMode="numeric"
              min={100000}
              step={10000}
              placeholder="Ej: 1200000"
              aria-invalid={Boolean(errors.monthlyRentCop)}
              aria-describedby={
                errors.monthlyRentCop
                  ? 'proposal-rent-formatted proposal-rent-error'
                  : 'proposal-rent-formatted'
              }
              {...form.register('monthlyRentCop', { valueAsNumber: true })}
            />
            <p id="proposal-rent-formatted" className="text-sm text-muted-foreground">
              {rentIsValid ? `${formatCOP(monthlyRentCop)} al mes` : 'Escribe el valor en pesos colombianos'}
            </p>
            {errors.monthlyRentCop ? (
              <p id="proposal-rent-error" className="text-sm text-destructive" role="alert">
                {errors.monthlyRentCop.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <p id="proposal-duration-label" className="text-sm leading-none font-medium">
              Duración del contrato
            </p>
            <div
              role="radiogroup"
              aria-labelledby="proposal-duration-label"
              aria-describedby={errors.durationMonths ? 'proposal-duration-error' : undefined}
              className="grid grid-cols-2 gap-3"
            >
              {CONTRACT_DURATIONS.map((option, index) => {
                const selected = durationMonths === option.months
                return (
                  <button
                    key={option.months}
                    ref={(element) => {
                      durationRefs.current[index] = element
                    }}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => selectDuration(index, false)}
                    onKeyDown={(event) => handleDurationKeyDown(event, index)}
                    className={cn(
                      'flex flex-col items-start gap-0.5 rounded-xl border p-3 text-left transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                      selected
                        ? 'border-primary bg-primary/5 text-primary'
                        : 'bg-card hover:border-primary/40',
                    )}
                  >
                    <span className="text-sm font-semibold">{option.label}</span>
                    <span className="text-xs text-muted-foreground">
                      Comisión {option.commissionFactor === 1 ? '1' : '0,5'} × canon
                    </span>
                  </button>
                )
              })}
            </div>
            {errors.durationMonths ? (
              <p id="proposal-duration-error" className="text-sm text-destructive" role="alert">
                {errors.durationMonths.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="proposal-start">Fecha de inicio</Label>
            <Input
              id="proposal-start"
              type="date"
              min={todayISO()}
              aria-invalid={Boolean(errors.startDate)}
              aria-describedby={errors.startDate ? 'proposal-start-error' : undefined}
              {...form.register('startDate')}
            />
            {errors.startDate ? (
              <p id="proposal-start-error" className="text-sm text-destructive" role="alert">
                {errors.startDate.message}
              </p>
            ) : null}
          </div>

          <div aria-live="polite" className="rounded-xl border border-primary/40 bg-primary/5 p-3">
            <p className="text-sm font-medium">
              Comisión de la plataforma:{' '}
              <span className="text-base font-bold text-primary">
                {commission !== null ? formatCOP(commission) : '—'}
              </span>
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              6 meses → 0,5 × canon · 12 meses → 1 × canon. Solo tú ves este valor.
            </p>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={proposeMutation.isPending}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={proposeMutation.isPending}>
              {proposeMutation.isPending ? 'Enviando…' : 'Enviar propuesta'}
            </Button>
          </DialogFooter>

          <p className="text-xs text-muted-foreground">
            MR CAPITAL facilita el acuerdo; la formalización del contrato de arrendamiento (Ley 820
            de 2003) es responsabilidad de las partes.
          </p>
        </form>
      </DialogContent>
    </Dialog>
  )
}
