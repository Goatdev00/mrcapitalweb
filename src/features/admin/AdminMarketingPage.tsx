import { Link } from 'react-router-dom'
import { CalendarDays, ChevronRight, FileWarning, LineChart } from 'lucide-react'
import { EmptyState } from '@/components/shared/EmptyState'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ROUTES } from '@/config/constants'
import { useMarketingPlans } from '@/features/admin/hooks'
import { formatMonthName, formatPlanMonth } from '@/features/admin/marketing'
import type { MarketingPlanMeta } from '@/features/admin/marketing'
import { formatDateShort } from '@/lib/format'

/**
 * Hub de marketing: un recuadro por mes con plan cargado (etiqueta calendario,
 * p. ej. "Julio 2026"). Al abrir un recuadro se ve el plan completo de ese mes.
 * Es data-driven: cada mes aparece solo con cargar su fila en Supabase
 * (admin_docs, clave marketing_plan_AAAA_MM) — sin tocar el código.
 */

function PlanCard({ plan }: { plan: MarketingPlanMeta }) {
  return (
    <Link
      to={ROUTES.admin.marketingPlan(plan.key)}
      className="group rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <Card className="h-full gap-0 py-0 transition-colors group-hover:border-gold/50 group-hover:bg-gold/5">
        <div className="flex items-center gap-4 p-5">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <CalendarDays className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium tracking-wide text-gold-deep uppercase">
              {formatMonthName(plan.year, plan.month)}
            </p>
            <h2 className="font-display text-lg leading-tight font-semibold">
              {formatPlanMonth(plan.year, plan.month)}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Actualizado {formatDateShort(plan.updatedAt)}
            </p>
          </div>
          <ChevronRight
            className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
            aria-hidden
          />
        </div>
      </Card>
    </Link>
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
  const plans = data ?? []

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
      </header>
      <p className="mt-1 text-sm text-muted-foreground">
        Planes de crecimiento por mes. Abre un recuadro para ver el plan completo de ese mes.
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
            description="Cuando cargues el plan de un mes en Supabase (tabla admin_docs, clave marketing_plan_AAAA_MM, p. ej. marketing_plan_2026_07), aparecerá aquí como un recuadro."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {plans.map((plan) => (
              <PlanCard key={plan.key} plan={plan} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
