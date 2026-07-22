import { useQuery } from '@tanstack/react-query'
import { FileWarning } from 'lucide-react'
import { EmptyState } from '@/components/shared/EmptyState'
import { LoadingScreen } from '@/components/shared/LoadingScreen'
import { supabase } from '@/lib/supabase'

/**
 * El plan de marketing es un documento HTML autónomo que vive en Supabase
 * (tabla admin_docs, legible solo por admins vía RLS): así NO queda en el
 * repositorio ni en el bundle público. Se carga en vivo y se renderiza en un
 * <iframe> aislado, conservando sus estilos y scripts (copiar, barra de etapas).
 */
async function fetchMarketingPlan(): Promise<string | null> {
  const { data, error } = await supabase
    .from('admin_docs')
    .select('html')
    .eq('key', 'marketing_plan')
    .maybeSingle()
  if (error) throw error
  return data?.html ?? null
}

export default function AdminMarketingPage() {
  const { data, isPending, isError } = useQuery({
    queryKey: ['admin', 'marketing-plan'],
    queryFn: fetchMarketingPlan,
    staleTime: Infinity,
  })

  if (isPending) return <LoadingScreen label="Cargando el plan de marketing…" />

  if (isError || !data) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EmptyState
          icon={FileWarning}
          title="El plan aún no está cargado"
          description="No se pudo leer el plan de marketing. Verifica que se haya ejecutado la carga en Supabase (patch-marketing.sql) y que tu cuenta tenga permisos de administrador."
        />
      </div>
    )
  }

  return (
    <div className="h-[calc(100dvh-9rem)] w-full md:h-[calc(100dvh-4rem)]">
      <iframe
        title="MR CAPITAL — Plan de crecimiento 30 días"
        srcDoc={data}
        className="size-full border-0"
        allow="clipboard-write"
      />
    </div>
  )
}
