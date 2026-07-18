import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/auth-context'
import { supabase } from '@/lib/supabase'
import type { ContractProposalInput } from '@/schemas/contract.schema'
import type { ContractStatus, Conversation } from '@/types/domain'
import * as api from './api'

export const contractKeys = {
  all: ['contracts'] as const,
  list: ['contracts', 'list'] as const,
  byConversation: (conversationId: string) => ['contracts', 'conversation', conversationId] as const,
  revealed: (propertyId: string) => ['contracts', 'revealed', propertyId] as const,
}

export function useContracts() {
  const { user } = useAuth()
  return useQuery({
    queryKey: contractKeys.list,
    enabled: Boolean(user),
    queryFn: () => api.getContracts(user!.id),
  })
}

export function useConversationContracts(conversationId: string | undefined) {
  return useQuery({
    queryKey: contractKeys.byConversation(conversationId ?? ''),
    enabled: Boolean(conversationId),
    queryFn: () => api.getContractsByConversation(conversationId!),
  })
}

/**
 * Mantiene contratos vivos en tiempo real: INSERT (propuesta nueva) y UPDATE
 * (aceptar/rechazar/cancelar/activar). RLS solo entrega eventos de contratos
 * donde soy parte. Montar en el hilo del chat y en el panel de contratos.
 */
export function useContractsRealtime() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!user) return
    const invalidate = () => {
      void queryClient.invalidateQueries({ queryKey: contractKeys.all })
    }
    const channel = supabase
      .channel(`contracts-${user.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'contracts' }, invalidate)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'contracts' }, invalidate)
      .subscribe((status) => {
        // Reconciliar tras cada (re)conexión: si se perdió un UPDATE (p. ej.
        // una cancelación que revoca la dirección revelada), el refetch lo trae.
        if (status === 'SUBSCRIBED') invalidate()
      })

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [user, queryClient])
}

/** Traduce los errores del trigger de contratos a mensajes útiles */
function contractErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  if (message.includes('duplicate key') || message.includes('23505')) {
    return 'Ya hay una propuesta abierta en esta conversación. Cancélala antes de crear otra.'
  }
  if (message.includes('Transición de estado inválida')) {
    return 'El contrato cambió de estado; recarga para ver la versión actual.'
  }
  if (message.includes('Solo el estudiante')) return 'Solo el estudiante puede responder la propuesta.'
  if (message.includes('Solo el arrendador')) return 'Solo el arrendador puede realizar esta acción.'
  if (message.includes('fecha de inicio')) return 'La fecha de inicio no puede ser pasada.'
  return 'No se pudo completar la operación. Inténtalo de nuevo.'
}

export function useProposeContract() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ conversation, input }: { conversation: Conversation; input: ContractProposalInput }) =>
      api.createProposal(conversation, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: contractKeys.all })
      toast.success('Propuesta enviada. El estudiante la verá en el chat.')
    },
    onError: (error) => toast.error(contractErrorMessage(error)),
  })
}

export function useUpdateContractStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: ContractStatus }) =>
      api.updateContractStatus(id, status),
    onSuccess: (contract) => {
      void queryClient.invalidateQueries({ queryKey: contractKeys.all })
      // Al pasar a un estado que revoca el revelado, purgar la dirección del
      // caché (invalidate no basta: la query quedaría disabled con data vieja).
      if (!['accepted', 'pending_payment', 'active'].includes(contract.status)) {
        queryClient.removeQueries({ queryKey: contractKeys.revealed(contract.property_id) })
      }
      const messages: Partial<Record<ContractStatus, string>> = {
        accepted: '¡Propuesta aceptada! Ya puedes ver la dirección exacta del inmueble.',
        rejected: 'Propuesta rechazada.',
        cancelled: 'Contrato cancelado.',
        active: 'Contrato activo.',
        completed: 'Contrato marcado como completado.',
      }
      const message = messages[contract.status]
      if (message) toast.success(message)
    },
    onError: (error) => toast.error(contractErrorMessage(error)),
  })
}

/**
 * Dirección exacta revelada. Solo se consulta cuando el estado del contrato
 * la habilita (la RLS la protege de todos modos: sin derecho → null).
 */
export function useRevealedProperty(propertyId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: contractKeys.revealed(propertyId ?? ''),
    enabled: Boolean(propertyId) && enabled,
    queryFn: () => api.getRevealedProperty(propertyId!),
  })
}
