import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/auth-context'
import type { SearchFilters, PropertyWizardInput } from '@/schemas/property.schema'
import type { PropertyStatus } from '@/types/domain'
import * as api from './api'

// ─── Query keys ──────────────────────────────────────────────────────────────
export const propertyKeys = {
  search: (filters: SearchFilters) => ['properties', 'search', filters] as const,
  publicDetail: (id: string) => ['properties', 'public', id] as const,
  photos: (propertyId: string) => ['properties', 'photos', propertyId] as const,
  photosBatch: (ids: string[]) => ['properties', 'photos-batch', ids] as const,
  mine: ['properties', 'mine'] as const,
  myDetail: (id: string) => ['properties', 'mine', id] as const,
  favoriteIds: ['favorites', 'ids'] as const,
  favoriteProperties: ['favorites', 'properties'] as const,
}

// ─── Búsqueda pública ────────────────────────────────────────────────────────

export function useSearchProperties(filters: SearchFilters) {
  return useQuery({
    queryKey: propertyKeys.search(filters),
    queryFn: () => api.searchProperties(filters),
    placeholderData: (previous) => previous, // evita parpadeo al cambiar filtros
  })
}

export function usePublicProperty(id: string | undefined) {
  return useQuery({
    queryKey: propertyKeys.publicDetail(id ?? ''),
    queryFn: () => api.getPublicProperty(id!),
    enabled: Boolean(id),
  })
}

export function usePropertyPhotos(propertyId: string | undefined) {
  return useQuery({
    queryKey: propertyKeys.photos(propertyId ?? ''),
    queryFn: () => api.getPropertyPhotos(propertyId!),
    enabled: Boolean(propertyId),
  })
}

/** Fotos para un lote de tarjetas de resultados */
export function usePhotosByPropertyIds(ids: string[]) {
  const sorted = [...ids].sort()
  return useQuery({
    queryKey: propertyKeys.photosBatch(sorted),
    queryFn: () => api.getPhotosByPropertyIds(sorted),
    enabled: sorted.length > 0,
  })
}

// ─── CRUD del arrendador ─────────────────────────────────────────────────────

export function useMyProperties() {
  return useQuery({ queryKey: propertyKeys.mine, queryFn: api.getMyProperties })
}

export function useMyProperty(id: string | undefined) {
  return useQuery({
    queryKey: propertyKeys.myDetail(id ?? ''),
    queryFn: () => api.getMyProperty(id!),
    enabled: Boolean(id),
  })
}

export function usePropertyMutations() {
  const queryClient = useQueryClient()
  const { user } = useAuth()

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['properties'] })
  }

  const createDraft = useMutation({
    mutationFn: (input: PropertyWizardInput) => {
      if (!user) throw new Error('Sesión requerida')
      return api.createDraftProperty(user.id, input)
    },
    onSuccess: invalidate,
  })

  const update = useMutation({
    mutationFn: ({ id, input }: { id: string; input: PropertyWizardInput }) => {
      if (!user) throw new Error('Sesión requerida')
      return api.updateProperty(id, user.id, input)
    },
    onSuccess: invalidate,
  })

  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: PropertyStatus }) =>
      api.setPropertyStatus(id, status),
    onSuccess: invalidate,
  })

  const remove = useMutation({
    mutationFn: (id: string) => api.deleteProperty(id),
    onSuccess: invalidate,
  })

  return { createDraft, update, setStatus, remove }
}

// ─── Favoritos ───────────────────────────────────────────────────────────────

export function useFavoriteIds() {
  const { session } = useAuth()
  return useQuery({
    queryKey: propertyKeys.favoriteIds,
    queryFn: api.getFavoriteIds,
    enabled: Boolean(session),
  })
}

export function useFavoriteProperties() {
  const { session } = useAuth()
  return useQuery({
    queryKey: propertyKeys.favoriteProperties,
    queryFn: api.getFavoriteProperties,
    enabled: Boolean(session),
  })
}

/** Alterna favorito con actualización optimista sobre la lista de ids */
export function useToggleFavorite() {
  const queryClient = useQueryClient()
  const { user } = useAuth()

  return useMutation({
    mutationFn: async ({ propertyId, isFavorite }: { propertyId: string; isFavorite: boolean }) => {
      if (!user) throw new Error('Sesión requerida')
      if (isFavorite) {
        await api.removeFavorite(propertyId)
      } else {
        await api.addFavorite(user.id, propertyId)
      }
    },
    onMutate: async ({ propertyId, isFavorite }) => {
      await queryClient.cancelQueries({ queryKey: propertyKeys.favoriteIds })
      const previous = queryClient.getQueryData<string[]>(propertyKeys.favoriteIds)
      queryClient.setQueryData<string[]>(propertyKeys.favoriteIds, (ids = []) =>
        isFavorite ? ids.filter((id) => id !== propertyId) : [...ids, propertyId],
      )
      return { previous }
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(propertyKeys.favoriteIds, context.previous)
      }
      toast.error('No se pudo actualizar el favorito')
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['favorites'] })
    },
  })
}
