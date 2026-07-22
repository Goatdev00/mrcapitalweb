import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useProfile } from '@/features/auth/useProfile'
import * as api from './api'
import {
  deleteMarketingPlan,
  getMarketingPlanHtml,
  getMarketingPlans,
  planKeyFor,
  upsertMarketingPlan,
} from './marketing'

export const adminKeys = {
  review: ['admin', 'review'] as const,
  marketing: ['admin', 'marketing'] as const,
  marketingPlan: (key: string) => ['admin', 'marketing', key] as const,
}

/** ¿El usuario actual es administrador del equipo MR CAPITAL? */
export function useIsAdmin(): boolean {
  const { data } = useProfile()
  return data?.is_admin ?? false
}

/** Metadatos de los planes de marketing cargados (uno por mes) para el hub. */
export function useMarketingPlans() {
  const isAdmin = useIsAdmin()
  return useQuery({
    queryKey: adminKeys.marketing,
    enabled: isAdmin,
    queryFn: getMarketingPlans,
    staleTime: 5 * 60_000,
  })
}

/** HTML del plan de un mes concreto (para el visor). */
export function useMarketingPlan(key: string | undefined) {
  const isAdmin = useIsAdmin()
  return useQuery({
    queryKey: adminKeys.marketingPlan(key ?? ''),
    enabled: isAdmin && Boolean(key),
    queryFn: () => getMarketingPlanHtml(key ?? ''),
    staleTime: Infinity,
  })
}

/** Crea o reemplaza el plan de un mes desde el panel. */
export function useUpsertMarketingPlan() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { year: number; month: number; html: string }) =>
      upsertMarketingPlan(input),
    onSuccess: (_key, variables) => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.marketing })
      void queryClient.invalidateQueries({
        queryKey: adminKeys.marketingPlan(planKeyFor(variables.year, variables.month)),
      })
      toast.success('Plan guardado.')
    },
    onError: () => toast.error('No se pudo guardar el plan. ¿Corriste el patch de permisos?'),
  })
}

/** Elimina el plan de un mes desde el panel. */
export function useDeleteMarketingPlan() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (key: string) => deleteMarketingPlan(key),
    onSuccess: (_data, key) => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.marketing })
      queryClient.removeQueries({ queryKey: adminKeys.marketingPlan(key) })
      toast.success('Plan eliminado.')
    },
    onError: () => toast.error('No se pudo eliminar el plan.'),
  })
}

export function useReviewQueue() {
  const isAdmin = useIsAdmin()
  return useQuery({
    queryKey: adminKeys.review,
    enabled: isAdmin,
    queryFn: api.getPropertiesForReview,
  })
}

export function useModerateProperty() {
  const queryClient = useQueryClient()
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: adminKeys.review })
    void queryClient.invalidateQueries({ queryKey: ['properties'] })
  }

  const approve = useMutation({
    mutationFn: (id: string) => api.approveProperty(id),
    onSuccess: () => {
      invalidate()
      toast.success('Publicación aprobada y activada.')
    },
    onError: () => toast.error('No se pudo aprobar la publicación.'),
  })

  const reject = useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) => api.rejectProperty(id, note),
    onSuccess: () => {
      invalidate()
      toast.success('Publicación devuelta al arrendador.')
    },
    onError: () => toast.error('No se pudo rechazar la publicación.'),
  })

  return { approve, reject }
}
