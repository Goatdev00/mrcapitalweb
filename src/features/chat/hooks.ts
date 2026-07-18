import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/auth-context'
import { supabase } from '@/lib/supabase'
import type { Message } from '@/types/domain'
import * as api from './api'

export const chatKeys = {
  conversations: ['chat', 'conversations'] as const,
  conversation: (id: string) => ['chat', 'conversation', id] as const,
  messages: (conversationId: string) => ['chat', 'messages', conversationId] as const,
}

export function useConversations() {
  const { user } = useAuth()
  return useQuery({
    queryKey: chatKeys.conversations,
    enabled: Boolean(user),
    queryFn: () => api.getConversations(user!.id),
  })
}

/**
 * Mantiene la BANDEJA viva en tiempo real independientemente de qué hilo esté
 * abierto: escucha INSERT de mensajes (RLS solo entrega los de mis
 * conversaciones) e INSERT/UPDATE de conversaciones (nuevas conversaciones y
 * cambios de last_message_at por el trigger). Debe montarse una sola vez en un
 * contenedor siempre presente del chat (ChatPage).
 */
export function useInboxRealtime() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!user) return
    const invalidateInbox = () => {
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversations })
    }
    const channel = supabase
      .channel(`inbox-${user.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, invalidateInbox)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'conversations' }, invalidateInbox)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'conversations' }, invalidateInbox)
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [user, queryClient])
}

export function useConversation(id: string | undefined) {
  return useQuery({
    queryKey: chatKeys.conversation(id ?? ''),
    enabled: Boolean(id),
    queryFn: () => api.getConversation(id!),
  })
}

/**
 * Mensajes de una conversación con suscripción Realtime (postgres_changes
 * respeta RLS: solo llegan eventos de conversaciones donde soy participante).
 * Los INSERT entrantes se anexan al caché deduplicando por id, porque el
 * propio envío ya lo anexó de forma optimista-confirmada.
 */
export function useMessages(conversationId: string | undefined) {
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: chatKeys.messages(conversationId ?? ''),
    enabled: Boolean(conversationId),
    queryFn: () => api.getMessages(conversationId!),
  })

  useEffect(() => {
    if (!conversationId) return

    const channel = supabase
      .channel(`messages-${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const incoming = payload.new as Message
          queryClient.setQueryData<Message[]>(chatKeys.messages(conversationId), (old = []) =>
            old.some((m) => m.id === incoming.id) ? old : [...old, incoming],
          )
          // Reordenar la bandeja (last_message_at cambió vía trigger)
          void queryClient.invalidateQueries({ queryKey: chatKeys.conversations })
        },
      )
      .subscribe((status) => {
        // Cierra la ventana fetch-then-subscribe: cualquier mensaje insertado
        // entre el snapshot inicial y el 'joined' del canal no llegaría por
        // Realtime; al quedar suscritos, refrescamos para reconciliar el hueco.
        if (status === 'SUBSCRIBED') {
          void queryClient.invalidateQueries({ queryKey: chatKeys.messages(conversationId) })
        }
      })

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [conversationId, queryClient])

  return query
}

/**
 * Envío de mensajes. El resultado 'blocked' significa que el trigger del
 * servidor detectó datos de contacto: el mensaje NO existe y no debe
 * anexarse; la UI muestra la explicación de la política.
 */
export function useSendMessage(conversationId: string | undefined) {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (content: string): Promise<api.SendResult> => {
      if (!user || !conversationId) throw new Error('Sesión o conversación inválida')
      return api.sendMessage(conversationId, user.id, content)
    },
    onSuccess: (result) => {
      if (result.status === 'sent' && conversationId) {
        queryClient.setQueryData<Message[]>(chatKeys.messages(conversationId), (old = []) =>
          old.some((m) => m.id === result.message.id) ? old : [...old, result.message],
        )
        void queryClient.invalidateQueries({ queryKey: chatKeys.conversations })
      }
    },
  })
}

/** CTA "Iniciar conversación" del detalle (solo estudiantes) */
export function useStartConversation() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (propertyId: string) => {
      if (!user) throw new Error('Sesión requerida')
      return api.getOrCreateConversation(propertyId, user.id)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversations })
    },
  })
}
