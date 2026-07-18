import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CircleCheck, FileText } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { CONTRACT_DURATIONS, ROUTES } from '@/config/constants'
import { useUpdateContractStatus } from '@/features/contracts/hooks'
import { Separator } from '@/components/ui/separator'
import { formatCOP, formatDateLong } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Contract, ContractStatus, UserRole } from '@/types/domain'

/** Etiquetas de estado ÚNICAS — usar exactamente las mismas en chat y paneles */
export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
  proposed: 'Propuesta enviada',
  accepted: 'Aceptado',
  rejected: 'Rechazada',
  pending_payment: 'Pago pendiente',
  active: 'Activo',
  completed: 'Completado',
  cancelled: 'Cancelado',
}

type BadgeVariant = 'default' | 'secondary' | 'destructive' | 'outline'

/** Variantes de Badge por estado ÚNICAS — misma severidad visual en chat y paneles */
export const CONTRACT_STATUS_BADGE_VARIANTS: Record<ContractStatus, BadgeVariant> = {
  proposed: 'secondary',
  accepted: 'default',
  rejected: 'destructive',
  pending_payment: 'outline',
  active: 'default',
  completed: 'secondary',
  cancelled: 'outline',
}

const TERMINAL_STATUSES: ReadonlySet<ContractStatus> = new Set([
  'rejected',
  'completed',
  'cancelled',
])

interface ConfirmActionProps {
  trigger: ReactNode
  title: string
  description: string
  confirmLabel: string
  confirmVariant?: 'default' | 'destructive'
  onConfirm: () => void
}

/** Confirmación previa para acciones destructivas o irreversibles */
function ConfirmAction({
  trigger,
  title,
  description,
  confirmLabel,
  confirmVariant = 'destructive',
  onConfirm,
}: ConfirmActionProps) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Volver</AlertDialogCancel>
          <AlertDialogAction variant={confirmVariant} onClick={onConfirm}>
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

interface ContractProposalCardProps {
  contract: Contract
  viewerRole: UserRole
}

/**
 * Tarjeta de la propuesta de contrato en el hilo del chat (ambas partes).
 * Solo ofrece las acciones que la máquina de estados permite al rol del
 * espectador; el trigger SQL re-valida transición y actor en el servidor.
 */
export function ContractProposalCard({ contract, viewerRole }: ContractProposalCardProps) {
  const updateStatus = useUpdateContractStatus()
  const isPending = updateStatus.isPending
  const setStatus = (status: ContractStatus) => {
    updateStatus.mutate({ id: contract.id, status })
  }

  const isTerminal = TERMINAL_STATUSES.has(contract.status)
  const durationLabel =
    CONTRACT_DURATIONS.find((d) => d.months === contract.duration_months)?.label ??
    `${contract.duration_months} meses`

  return (
    <section
      aria-label="Propuesta de contrato"
      className={cn(
        'rounded-xl border border-primary/40 bg-card p-3 text-sm shadow-sm sm:p-4',
        isTerminal && 'border-border opacity-60',
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <FileText className="size-4 shrink-0 text-primary" aria-hidden />
        <h3 className="font-semibold">Propuesta de contrato</h3>
        <Badge variant={CONTRACT_STATUS_BADGE_VARIANTS[contract.status]} className="ml-auto">
          {CONTRACT_STATUS_LABELS[contract.status]}
        </Badge>
      </div>

      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted-foreground">Canon</dt>
        <dd className="font-medium">
          {formatCOP(contract.monthly_rent_cop)}
          <span className="font-normal text-muted-foreground"> /mes</span>
        </dd>
        <dt className="text-muted-foreground">Duración</dt>
        <dd className="font-medium">{durationLabel}</dd>
        <dt className="text-muted-foreground">Inicio</dt>
        <dd className="font-medium">{formatDateLong(contract.start_date)}</dd>
      </dl>

      {/* La comisión solo la ve el arrendador; nunca se expone al estudiante */}
      {viewerRole === 'landlord' ? (
        <>
          <Separator className="my-3" />
          <p className="rounded-lg bg-primary/5 px-3 py-2 font-medium text-primary">
            Comisión de la plataforma: {formatCOP(contract.commission_cop)}
          </p>
        </>
      ) : null}

      {contract.status === 'proposed' && viewerRole === 'student' ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={isPending} onClick={() => setStatus('accepted')}>
            Aceptar
          </Button>
          <ConfirmAction
            trigger={
              <Button type="button" size="sm" variant="outline" disabled={isPending}>
                Rechazar
              </Button>
            }
            title="¿Rechazar la propuesta?"
            description="La propuesta quedará rechazada. El arrendador podrá enviarte una nueva si siguen conversando."
            confirmLabel="Rechazar"
            onConfirm={() => setStatus('rejected')}
          />
        </div>
      ) : null}

      {contract.status === 'proposed' && viewerRole === 'landlord' ? (
        <div className="mt-3">
          <ConfirmAction
            trigger={
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                disabled={isPending}
              >
                Retirar propuesta
              </Button>
            }
            title="¿Retirar la propuesta?"
            description="La propuesta se cancelará y el estudiante ya no podrá aceptarla. Podrás enviar una nueva."
            confirmLabel="Retirar"
            onConfirm={() => setStatus('cancelled')}
          />
        </div>
      ) : null}

      {contract.status === 'accepted' && viewerRole === 'student' ? (
        <div className="mt-3 space-y-2">
          <div className="space-y-1 rounded-lg bg-primary/5 p-3">
            <p className="flex items-start gap-1.5 font-medium text-primary">
              <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
              ¡Aceptado! La dirección exacta ya está disponible en Mis contratos.
            </p>
            <Link
              to={ROUTES.student.contracts}
              className="inline-block font-medium underline underline-offset-4"
            >
              Ir a Mis contratos
            </Link>
          </div>
          <ConfirmAction
            trigger={
              <Button type="button" size="sm" variant="outline" disabled={isPending}>
                Cancelar contrato
              </Button>
            }
            title="¿Cancelar el contrato?"
            description="El acuerdo aceptado quedará cancelado para ambas partes. Esta acción no se puede deshacer."
            confirmLabel="Cancelar contrato"
            onConfirm={() => setStatus('cancelled')}
          />
        </div>
      ) : null}

      {contract.status === 'accepted' && viewerRole === 'landlord' ? (
        <div className="mt-3 space-y-2">
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={isPending} onClick={() => setStatus('active')}>
              Activar contrato
            </Button>
            <ConfirmAction
              trigger={
                <Button type="button" size="sm" variant="outline" disabled={isPending}>
                  Cancelar
                </Button>
              }
              title="¿Cancelar el contrato?"
              description="El acuerdo aceptado quedará cancelado para ambas partes. Esta acción no se puede deshacer."
              confirmLabel="Cancelar contrato"
              onConfirm={() => setStatus('cancelled')}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Al activarlo, puedes marcar el inmueble como arrendado desde Mis inmuebles.
          </p>
        </div>
      ) : null}

      {contract.status === 'pending_payment' ? (
        <div className="mt-3 space-y-2">
          <p className="text-muted-foreground">Esperando confirmación del pago</p>
          <div className="flex flex-wrap gap-2">
            {viewerRole === 'landlord' ? (
              <Button
                type="button"
                size="sm"
                disabled={isPending}
                onClick={() => setStatus('active')}
              >
                Activar contrato
              </Button>
            ) : null}
            <ConfirmAction
              trigger={
                <Button type="button" size="sm" variant="outline" disabled={isPending}>
                  Cancelar
                </Button>
              }
              title="¿Cancelar el contrato?"
              description="El contrato quedará cancelado para ambas partes. Esta acción no se puede deshacer."
              confirmLabel="Cancelar contrato"
              onConfirm={() => setStatus('cancelled')}
            />
          </div>
        </div>
      ) : null}

      {contract.status === 'active' ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {viewerRole === 'landlord' ? (
            <ConfirmAction
              trigger={
                <Button type="button" size="sm" disabled={isPending}>
                  Marcar como completado
                </Button>
              }
              title="¿Marcar el contrato como completado?"
              description="Úsalo cuando el arriendo haya terminado según lo acordado."
              confirmLabel="Completar"
              confirmVariant="default"
              onConfirm={() => setStatus('completed')}
            />
          ) : null}
          <ConfirmAction
            trigger={
              <Button type="button" size="sm" variant="outline" disabled={isPending}>
                Cancelar
              </Button>
            }
            title="¿Cancelar el contrato activo?"
            description="El contrato quedará cancelado para ambas partes. Esta acción no se puede deshacer."
            confirmLabel="Cancelar contrato"
            onConfirm={() => setStatus('cancelled')}
          />
        </div>
      ) : null}
    </section>
  )
}
