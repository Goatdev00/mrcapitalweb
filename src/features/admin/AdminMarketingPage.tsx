import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, FileWarning, LineChart, Loader2, Plus, Trash2 } from 'lucide-react'
import { EmptyState } from '@/components/shared/EmptyState'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ROUTES } from '@/config/constants'
import { useDeleteMarketingPlan, useMarketingPlans } from '@/features/admin/hooks'
import { formatMonthName, formatPlanMonth } from '@/features/admin/marketing'
import type { MarketingPlanMeta } from '@/features/admin/marketing'
import { MarketingPlanDialog } from '@/features/admin/MarketingPlanDialog'
import { formatDateShort } from '@/lib/format'

/**
 * Hub de marketing: un recuadro por mes con plan cargado (etiqueta calendario,
 * p. ej. "Julio 2026"). El admin agrega meses con el botón «+» (popup) y puede
 * eliminarlos; todo se guarda en Supabase (admin_docs) sin tocar SQL. Es
 * data-driven por la convención de clave marketing_plan_AAAA_MM.
 */

function PlanCard({ plan, onDelete }: { plan: MarketingPlanMeta; onDelete: () => void }) {
  const label = formatPlanMonth(plan.year, plan.month)
  return (
    <Card className="group relative gap-0 overflow-hidden py-0 transition-colors hover:border-gold/50 hover:bg-gold/5">
      <div className="flex items-center gap-4 p-5">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <CalendarDays className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium tracking-wide text-gold-deep uppercase">
            {formatMonthName(plan.year, plan.month)}
          </p>
          <h2 className="font-display text-lg leading-tight font-semibold">{label}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Actualizado {formatDateShort(plan.updatedAt)}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="relative z-10 shrink-0 text-muted-foreground hover:text-destructive"
          onClick={onDelete}
          aria-label={`Eliminar el plan de ${label}`}
        >
          <Trash2 className="size-4" aria-hidden />
        </Button>
      </div>
      {/* Overlay: toda la tarjeta abre el plan; el botón eliminar queda por encima (z-10). */}
      <Link
        to={ROUTES.admin.marketingPlan(plan.key)}
        className="absolute inset-0 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        aria-label={`Abrir el plan de ${label}`}
      />
    </Card>
  )
}

function PlanCardSkeleton() {
  return (
    <Card className="gap-0 py-0">
      <div className="flex items-center gap-4 p-5">
        <Skeleton className="size-12 shrink-0 rounded-xl" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-3 w-28" />
        </div>
      </div>
    </Card>
  )
}

export default function AdminMarketingPage() {
  const { data, isPending, isError, refetch } = useMarketingPlans()
  const del = useDeleteMarketingPlan()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<MarketingPlanMeta | null>(null)

  const plans = data ?? []
  const existingKeys = new Set(plans.map((plan) => plan.key))

  function handleConfirmDelete() {
    if (!deleteTarget) return
    del.mutate(deleteTarget.key, { onSuccess: () => setDeleteTarget(null) })
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <header className="flex flex-wrap items-center gap-3">
        <LineChart className="size-7 text-gold-deep" aria-hidden />
        <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">Marketing</h1>
        {!isPending && !isError ? (
          <Badge variant="outline" className="border-gold/40 text-gold-deep">
            {plans.length}
          </Badge>
        ) : null}
        <Button className="ml-auto" onClick={() => setDialogOpen(true)}>
          <Plus aria-hidden />
          <span className="hidden sm:inline">Agregar plan</span>
        </Button>
      </header>
      <p className="mt-1 text-sm text-muted-foreground">
        Planes de crecimiento por mes. Abre un recuadro para ver el plan completo, o agrega uno
        nuevo con «+».
      </p>

      <div className="mt-8">
        {isPending ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <PlanCardSkeleton />
            <PlanCardSkeleton />
            <PlanCardSkeleton />
          </div>
        ) : isError ? (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center">
            <p className="text-sm text-destructive">No se pudieron cargar los planes de marketing.</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => void refetch()}>
              Reintentar
            </Button>
          </div>
        ) : plans.length === 0 ? (
          <EmptyState
            icon={FileWarning}
            title="Aún no hay planes cargados"
            description="Agrega el plan de un mes con el botón «+»: eliges el mes y subes (o pegas) su HTML. Aparecerá aquí como un recuadro."
            action={
              <Button onClick={() => setDialogOpen(true)}>
                <Plus aria-hidden />
                Agregar plan
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {plans.map((plan) => (
              <PlanCard key={plan.key} plan={plan} onDelete={() => setDeleteTarget(plan)} />
            ))}
          </div>
        )}
      </div>

      <MarketingPlanDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        existingKeys={existingKeys}
      />

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !del.isPending) setDeleteTarget(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminar plan</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? `Se eliminará el plan de ${formatPlanMonth(deleteTarget.year, deleteTarget.month)}. Esta acción no se puede deshacer.`
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={del.isPending}>Cancelar</AlertDialogCancel>
            <Button variant="destructive" onClick={handleConfirmDelete} disabled={del.isPending}>
              {del.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              Eliminar
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
