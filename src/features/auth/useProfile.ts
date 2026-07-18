import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from './auth-context'
import type { Profile } from '@/types/domain'

export const profileQueryKey = (userId: string | undefined) => ['profile', userId] as const

/**
 * Perfil del usuario autenticado. Reintenta brevemente si el trigger
 * handle_new_user aún no ha materializado la fila (carrera al registrarse).
 */
export function useProfile() {
  const { user } = useAuth()

  return useQuery<Profile | null>({
    queryKey: profileQueryKey(user?.id),
    enabled: Boolean(user),
    retry: 3,
    retryDelay: 500,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user!.id)
        .maybeSingle()
      if (error) throw error
      if (!data) throw new Error('El perfil aún no existe')
      return data
    },
  })
}
