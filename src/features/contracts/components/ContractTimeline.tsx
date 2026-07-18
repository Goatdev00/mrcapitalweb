import { formatDateShort } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Contract, ContractStatus } from '@/types/domain'

/**
 * Nivel del flujo feliz alcanzado por el contrato:
 * proposed(1) → accepted(2) → pending_payment(2.5) → active(3) → completed(4).
 * rejected corta tras 1; cancelled corta tras el último alcanzado (si hubo
 * respuesta del estudiante llegó al menos a 2, si no, solo a 1).
 */
function reachedLevel(contract: Contract): number {
  if (contract.status === 'cancelled') return contract.responded_at ? 2 : 1
  const levels: Record<Exclude<ContractStatus, 'cancelled'>, number> = {
    proposed: 1,
    accepted: 2,
    pending_payment: 2.5,
    active: 3,
    completed: 4,
    rejected: 1,
  }
  return levels[contract.status]
}

interface TimelineStep {
  key: string
  label: string
  /** Fecha del hito cuando se conoce; null si es futuro o no quedó registrada */
  date: string | null
  reached: boolean
  current: boolean
  destructive: boolean
}

function buildSteps(contract: Contract): TimelineStep[] {
  const { status } = contract
  const reach = reachedLevel(contract)
  const negative = status === 'rejected' || status === 'cancelled'

  const happy: Array<{ key: string; level: number; label: string; date: string | null }> = [
    { key: 'proposed', level: 1, label: 'Propuesta enviada', date: contract.created_at },
    { key: 'accepted', level: 2, label: 'Aceptado', date: contract.responded_at },
    // El paso de pago solo aparece cuando el contrato está realmente en él
    ...(status === 'pending_payment'
      ? [{ key: 'pending_payment', level: 2.5, label: 'Pago pendiente', date: contract.updated_at }]
      : []),
    {
      key: 'active',
      level: 3,
      label: 'Activo',
      date: status === 'active' ? contract.updated_at : null,
    },
    {
      key: 'completed',
      level: 4,
      label: 'Completado',
      date: status === 'completed' ? contract.updated_at : null,
    },
  ]

  // En terminales negativos la línea solo muestra lo alcanzado + el cierre
  const visible = negative ? happy.filter((step) => step.level <= reach) : happy

  const steps: TimelineStep[] = visible.map((step) => ({
    key: step.key,
    label: step.label,
    date: step.level <= reach ? step.date : null,
    reached: step.level <= reach,
    current: !negative && step.level === reach,
    destructive: false,
  }))

  if (status === 'rejected') {
    steps.push({
      key: 'rejected',
      label: 'Rechazada',
      date: contract.responded_at ?? contract.updated_at,
      reached: true,
      current: true,
      destructive: true,
    })
  }
  if (status === 'cancelled') {
    steps.push({
      key: 'cancelled',
      label: 'Cancelado',
      date: contract.updated_at,
      reached: true,
      current: true,
      destructive: true,
    })
  }
  return steps
}

interface ContractTimelineProps {
  contract: Contract
}

/**
 * Línea de tiempo vertical del contrato: pasos alcanzados con punto relleno,
 * futuros en hueco, el actual destacado con anillo y aria-current="step".
 */
export function ContractTimeline({ contract }: ContractTimelineProps) {
  const steps = buildSteps(contract)

  return (
    <ol aria-label="Línea de tiempo del contrato" className="text-sm">
      {steps.map((step, index) => {
        const isLast = index === steps.length - 1
        return (
          <li
            key={step.key}
            aria-current={step.current ? 'step' : undefined}
            className={cn('relative pl-7', !isLast && 'pb-5')}
          >
            {!isLast ? (
              <span aria-hidden className="absolute top-4 bottom-0 left-[7px] w-px bg-border" />
            ) : null}
            <span
              aria-hidden
              className={cn(
                'absolute top-0.5 left-0 size-4 rounded-full border-2',
                step.destructive
                  ? 'border-destructive bg-destructive'
                  : step.reached
                    ? 'border-primary bg-primary'
                    : 'border-muted-foreground/30 bg-background',
                step.current &&
                  (step.destructive ? 'ring-2 ring-destructive/30' : 'ring-2 ring-primary/30'),
              )}
            />
            <p
              className={cn(
                'leading-tight font-medium',
                !step.reached && 'text-muted-foreground',
                step.destructive && 'text-destructive',
              )}
            >
              {step.label}
            </p>
            {step.date ? (
              <p className="mt-0.5 text-xs text-muted-foreground">{formatDateShort(step.date)}</p>
            ) : null}
          </li>
        )
      })}
    </ol>
  )
}
