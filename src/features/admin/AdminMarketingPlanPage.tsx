import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, FileWarning } from 'lucide-react'
import { EmptyState } from '@/components/shared/EmptyState'
import { LoadingScreen } from '@/components/shared/LoadingScreen'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/config/constants'
import { useMarketingPlan } from '@/features/admin/hooks'
import { formatPlanMonth, parsePlanKey } from '@/features/admin/marketing'

/**
 * Visor del plan de un mes: renderiza el HTML autónomo (traído de admin_docs)
 * en un <iframe> aislado, conservando sus estilos y scripts (copiar, etapas).
 * Encabezado con "volver" al hub y el mes en curso.
 */
export default function AdminMarketingPlanPage() {
  const { planKey } = useParams<{ planKey: string }>()
  const parsed = planKey ? parsePlanKey(planKey) : null
  const title = parsed ? formatPlanMonth(parsed.year, parsed.month) : 'Plan de marketing'
  const { data, isPending, isError } = useMarketingPlan(planKey)

  if (isPending) return <LoadingScreen label={`Cargando el plan de ${title}…`} />

  if (isError || !data) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EmptyState
          icon={FileWarning}
          title="No se pudo abrir este plan"
          description="El plan de este mes no está disponible. Verifica que su documento esté cargado en Supabase (admin_docs) y que tu cuenta tenga permisos de administrador."
          action={
            <Button asChild variant="outline">
              <Link to={ROUTES.admin.marketing}>
                <ArrowLeft aria-hidden />
                Volver a Marketing
              </Link>
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <div className="flex h-[calc(100dvh-9rem)] flex-col md:h-[calc(100dvh-4rem)]">
      <div className="flex items-center gap-3 border-b border-gold/20 bg-background/80 px-4 py-2.5">
        <Button asChild variant="ghost" size="sm" className="px-2">
          <Link to={ROUTES.admin.marketing}>
            <ArrowLeft aria-hidden />
            <span className="hidden sm:inline">Marketing</span>
          </Link>
        </Button>
        <h1 className="font-display truncate text-base font-semibold sm:text-lg">{title}</h1>
      </div>
      <iframe
        title={`MR CAPITAL — Plan de ${title}`}
        srcDoc={data}
        className="min-h-0 w-full flex-1 border-0"
        allow="clipboard-write"
      />
    </div>
  )
}
