import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { University } from '@/types/domain'

export function useUniversities() {
  return useQuery<University[]>({
    queryKey: ['universities'],
    staleTime: Infinity, // catálogo estático (seed)
    queryFn: async () => {
      const { data, error } = await supabase.from('universities').select('*').order('name')
      if (error) throw error
      return data
    },
  })
}
