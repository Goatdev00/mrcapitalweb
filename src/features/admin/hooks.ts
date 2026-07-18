import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useProfile } from '@/features/auth/useProfile'
import * as api from './api'

export const adminKeys = {
  review: ['admin', 'review'] as const,
}

/** ¿El usuario actual es administrador del equipo MR CAPITAL? */
export function useIsAdmin(): boolean {
  const { data } = useProfile()
  return data?.is_admin ?? false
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
