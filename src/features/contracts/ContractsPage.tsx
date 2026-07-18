import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, FileText, History, Home } from 'lucide-react'
import { EmptyState } from '@/components/shared/EmptyState'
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
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CONTRACT_DURATIONS, ROUTES } from '@/config/constants'
import { useAuth } from '@/features/auth/auth-context'
import { useProfile } from '@/features/auth/useProfile'
import type { ContractListItem } from '@/features/contracts/api'
import {
  CONTRACT_STATUS_BADGE_VARIANTS,
  CONTRACT_STATUS_LABELS,
} from '@/features/contracts/components/ContractProposalCard'
import { ContractTimeline } from '@/features/contracts/components/ContractTimeline'
import { RevealedAddress } from '@/features/contracts/components/RevealedAddress'
import {
  useContracts,
  useContractsRealtime,
  useUpdateContractStatus,
} from '@/features/contracts/hooks'
import { formatCOP, formatDateLong } from '@/lib/format'
import { photoUrl } from '@/lib/storage'
import { cn } from '@/lib/utils'
import type { ContractStatus } from '@/types/domain'

/** Estados de la pestaña "En curso"; el resto va a "Historial" */
const ONGOING_STATUSES: ContractStatus[] = ['proposed', 'accepted', 'pending_payment', 'active']

/** Estados que revelan la dirección exacta al estudiante (espejo de la RLS) */
const REVEALED_STATUSES: ContractStatus[] = ['accepted', 'pending_payment', 'active']

/**
 * Panel de contratos para ambos roles (/estudiante/contratos y
 * /arrendador/contratos). Las acciones ofrecidas dependen del estado y del
 * rol; el trigger SQL re-valida cada transición de todos modos.
 */
export default function ContractsPage() {
  const { user } = useAuth()
  const profileQuery = useProfile()
  const contractsQuery = useContracts()
  useContractsRealtime()

  const items = contractsQuery.data ?? []
  const ongoing = items.filter((item) => ONGOING_STATUSES.includes(item.contract.status))
  const history = items.filter((item) => !ONGOING_STATUSES.includes(item.contract.status))
  const isLoading = contractsQuery.isPending || profileQuery.isPending
  const role = profileQuery.data?.role ?? 'student'

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Mis contratos</h1>
      <p className="mt-1 text-muted-foreground" aria-live="polite">
        {isLoading
          ? 'Cargando tus contratos…'
          : items.length === 0
            ? 'Tus propuestas y contratos aparecerán aquí'
            : `${items.length} ${items.length === 1 ? 'contrato' : 'contratos'}`}
      </p>

      {isLoading ? (
        <div className="mt-6 space-y-4">
          {Array.from({ length: 3 }, (_, i) => (
            <ContractCardSkeleton key={i} />
          ))}
        </div>
      ) : contractsQuery.isError ? (
        <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-16 text-center">
          <p className="text-sm text-muted-foreground">No pudimos cargar tus contratos.</p>
          <Button type="button" variant="outline" onClick={() => void contractsQuery.refetch()}>
            Reintentar
          </Button>
        </div>
      ) : (
        <Tabs defaultValue="en-curso" className="mt-6">
          <TabsList className="w-full sm:w-fit">
            <TabsTrigger value="en-curso">En curso ({ongoing.length})</TabsTrigger>
            <TabsTrigger value="historial">Historial ({history.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="en-curso" className="mt-2">
            {ongoing.length === 0 ? (
              role === 'student' ? (
                <EmptyState
                  icon={FileText}
                  title="Aún no tienes contratos en curso"
                  description="Cuando un arrendador te proponga un contrato desde el chat, aparecerá aquí para que lo revises."
                  action={
                    <Button asChild>
                      <Link to={ROUTES.search}>Busca tu vivienda</Link>
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={FileText}
                  title="Aún no tienes contratos en curso"
                  description="Propón contratos desde tus chats con los estudiantes interesados en tus inmuebles."
                  action={
                    <Button asChild variant="outline">
                      <Link to={ROUTES.landlord.chats}>Ir a mis chats</Link>
                    </Button>
                  }
                />
              )
            ) : (
              <div className="space-y-4">
                {ongoing.map((item) => (
                  <ContractCard key={item.contract.id} item={item} viewerId={user?.id ?? ''} />
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="historial" className="mt-2">
            {history.length === 0 ? (
              <EmptyState
                icon={History}
                title="Sin historial todavía"
                description="Los contratos rechazados, completados o cancelados aparecerán aquí."
              />
            ) : (
              <div className="space-y-4">
                {history.map((item) => (
                  <ContractCard key={item.contract.id} item={item} viewerId={user?.id ?? ''} />
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      )}

      <p className="mt-10 rounded-lg border bg-muted/40 p-4 text-xs leading-relaxed text-muted-foreground">
        MR CAPITAL facilita el acuerdo; la formalización legal del contrato de arrendamiento (Ley
        820 de 2003) es responsabilidad de las partes.
      </p>
    </div>
  )
}

interface ContractCardProps {
  item: ContractListItem
  viewerId: string
}

function ContractCard({ item, viewerId }: ContractCardProps) {
  const { contract, counterpart, property } = item
  const [open, setOpen] = useState(false)
  const { mutate, isPending } = useUpdateContractStatus()

  // El rol se deriva del propio contrato: infalible aunque el perfil tarde
  const isStudent = contract.student_id === viewerId
  const detailsId = `detalles-contrato-${contract.id}`
  const duration = CONTRACT_DURATIONS.find((d) => d.months === contract.duration_months)
  const durationLabel = duration?.label ?? `${contract.duration_months} meses`
  const counterpartName = counterpart?.full_name ?? 'Usuario'
  const isTerminal =
    contract.status === 'rejected' ||
    contract.status === 'completed' ||
    contract.status === 'cancelled'
  const showAddress = isStudent && REVEALED_STATUSES.includes(contract.status)

  const update = (status: ContractStatus) => {
    mutate({ id: contract.id, status })
  }

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex items-start gap-3 p-4">
        {property?.cover_path ? (
          <img
            src={photoUrl(property.cover_path)}
            alt=""
            loading="lazy"
            className="size-20 shrink-0 rounded-lg object-cover"
          />
        ) : (
          <span className="flex size-20 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <Home className="size-6" aria-hidden />
          </span>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
            <h2 className="min-w-0 truncate font-semibold">
              {property?.title ?? 'Inmueble no disponible'}
            </h2>
            <Badge variant={CONTRACT_STATUS_BADGE_VARIANTS[contract.status]}>
              {CONTRACT_STATUS_LABELS[contract.status]}
            </Badge>
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Avatar size="sm">
              {counterpart?.avatar_url ? <AvatarImage src={counterpart.avatar_url} alt="" /> : null}
              <AvatarFallback>{counterpartName.charAt(0).toUpperCase()}</AvatarFallback>
            </Avatar>
            <span className="truncate">{counterpartName}</span>
          </div>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 px-4 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs text-muted-foreground">Canon mensual</dt>
          <dd className="font-medium">{formatCOP(contract.monthly_rent_cop)}/mes</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Duración</dt>
          <dd className="font-medium">{durationLabel}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Inicio</dt>
          <dd className="font-medium">{formatDateLong(contract.start_date)}</dd>
        </div>
      </dl>

      {/* La comisión solo la ve el arrendador; nunca se expone al estudiante */}
      {!isStudent ? (
        <div className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
          <span className="text-muted-foreground">
            Comisión MR CAPITAL
            {duration ? ` (${duration.commissionFactor === 1 ? '1' : '0,5'} × canon)` : ''}
          </span>
          <span className="font-semibold">{formatCOP(contract.commission_cop)}</span>
        </div>
      ) : null}

      <Button
        type="button"
        variant="ghost"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={open ? detailsId : undefined}
        className="mt-3 w-full rounded-none border-t text-muted-foreground"
      >
        {open ? 'Ocultar detalles' : 'Ver detalles'}
        <ChevronDown className={cn('transition-transform', open && 'rotate-180')} aria-hidden />
      </Button>

      {open ? (
        <div id={detailsId} className="space-y-5 border-t p-4">
          <ContractTimeline contract={contract} />

          {showAddress ? <RevealedAddress propertyId={contract.property_id} enabled /> : null}

          {!isTerminal ? (
            <div className="flex flex-wrap gap-2">
              {contract.status === 'proposed' && isStudent ? (
                <>
                  <Button type="button" disabled={isPending} onClick={() => update('accepted')}>
                    Aceptar propuesta
                  </Button>
                  <ConfirmAction
                    trigger="Rechazar"
                    title="¿Rechazar esta propuesta?"
                    description="El arrendador verá la propuesta como rechazada y quedará cerrada. Esta acción no se puede deshacer."
                    confirmLabel="Sí, rechazar"
                    disabled={isPending}
                    onConfirm={() => update('rejected')}
                  />
                </>
              ) : null}

              {contract.status === 'proposed' && !isStudent ? (
                <ConfirmAction
                  trigger="Retirar propuesta"
                  title="¿Retirar esta propuesta?"
                  description="La propuesta se cancelará y el estudiante ya no podrá aceptarla. Podrás crear una nueva desde el chat."
                  confirmLabel="Sí, retirar"
                  disabled={isPending}
                  onConfirm={() => update('cancelled')}
                />
              ) : null}

              {(contract.status === 'accepted' || contract.status === 'pending_payment') &&
              !isStudent ? (
                <Button type="button" disabled={isPending} onClick={() => update('active')}>
                  Marcar como activo
                </Button>
              ) : null}

              {contract.status === 'active' && !isStudent ? (
                <ConfirmAction
                  trigger="Marcar como completado"
                  title="¿Marcar el contrato como completado?"
                  description="Úsalo cuando el arriendo haya terminado según lo acordado. Esta acción no se puede deshacer."
                  confirmLabel="Completar"
                  confirmVariant="default"
                  disabled={isPending}
                  onConfirm={() => update('completed')}
                />
              ) : null}

              {contract.status !== 'proposed' ? (
                <ConfirmAction
                  trigger="Cancelar contrato"
                  title="¿Cancelar este contrato?"
                  description="El contrato quedará cancelado para ambas partes. Esta acción no se puede deshacer."
                  confirmLabel="Sí, cancelar"
                  disabled={isPending}
                  onConfirm={() => update('cancelled')}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </Card>
  )
}

interface ConfirmActionProps {
  trigger: string
  title: string
  description: string
  confirmLabel: string
  /** 'default' para acciones terminales no destructivas (p. ej. completar) */
  confirmVariant?: 'default' | 'destructive'
  disabled: boolean
  onConfirm: () => void
}

/** Acción terminal con confirmación (rechazar, retirar, cancelar, completar) */
function ConfirmAction({
  trigger,
  title,
  description,
  confirmLabel,
  confirmVariant = 'destructive',
  disabled,
  onConfirm,
}: ConfirmActionProps) {
  const isDestructive = confirmVariant === 'destructive'
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant={isDestructive ? 'outline' : 'default'}
          disabled={disabled}
          className={isDestructive ? 'text-destructive hover:text-destructive' : undefined}
        >
          {trigger}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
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

function ContractCardSkeleton() {
  return (
    <Card aria-hidden className="gap-0 overflow-hidden py-0">
      <div className="flex items-start gap-3 p-4">
        <Skeleton className="size-20 shrink-0 rounded-lg" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-3 w-1/3" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      </div>
      <div className="px-4 pb-4">
        <Skeleton className="h-9 w-full rounded-lg" />
      </div>
    </Card>
  )
}
