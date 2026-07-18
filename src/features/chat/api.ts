import { supabase } from '@/lib/supabase'
import type { Conversation, Message, PublicProfile } from '@/types/domain'
import type { Database } from '@/types/database.types'

export type ConversationPropertyCard =
  Database['public']['Functions']['conversation_property_cards']['Returns'][number]

/** Conversación enriquecida para la bandeja */
export interface ConversationListItem {
  conversation: Conversation
  /** La otra parte (estudiante para el arrendador y viceversa) */
  counterpart: PublicProfile | null
  property: ConversationPropertyCard | null
}

/**
 * Bandeja del usuario actual (RLS devuelve solo las suyas), enriquecida con
 * la tarjeta segura del inmueble (RPC definer) y el perfil público de la
 * contraparte. Ordenada por actividad reciente.
 */
export async function getConversations(currentUserId: string): Promise<ConversationListItem[]> {
  const { data: conversations, error } = await supabase
    .from('conversations')
    .select('*')
    .order('last_message_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
  if (error) throw error
  if (conversations.length === 0) return []

  const ids = conversations.map((c) => c.id)
  const counterpartIds = [
    ...new Set(
      conversations.map((c) => (c.student_id === currentUserId ? c.landlord_id : c.student_id)),
    ),
  ]

  const [cardsResult, profilesResult] = await Promise.all([
    supabase.rpc('conversation_property_cards', { p_conversation_ids: ids }),
    supabase.from('profiles_public').select('*').in('id', counterpartIds),
  ])
  if (cardsResult.error) throw cardsResult.error
  if (profilesResult.error) throw profilesResult.error

  const cardsByConversation = new Map(cardsResult.data.map((card) => [card.conversation_id, card]))
  const profilesById = new Map(profilesResult.data.map((p) => [p.id, p]))

  return conversations.map((conversation) => ({
    conversation,
    counterpart:
      profilesById.get(
        conversation.student_id === currentUserId
          ? conversation.landlord_id
          : conversation.student_id,
      ) ?? null,
    property: cardsByConversation.get(conversation.id) ?? null,
  }))
}

export async function getConversation(id: string): Promise<Conversation | null> {
  const { data, error } = await supabase.from('conversations').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  return data
}

/**
 * Inicia (o reanuda) la conversación del estudiante actual sobre un inmueble.
 * El trigger valida que el inmueble esté activo y fija landlord_id; el
 * constraint UNIQUE (property_id, student_id) resuelve la carrera del doble clic.
 */
export async function getOrCreateConversation(
  propertyId: string,
  studentId: string,
): Promise<Conversation> {
  const { data: existing, error: findError } = await supabase
    .from('conversations')
    .select('*')
    .eq('property_id', propertyId)
    .eq('student_id', studentId)
    .maybeSingle()
  if (findError) throw findError
  if (existing) return existing

  const { data, error } = await supabase
    .from('conversations')
    .insert({ property_id: propertyId, student_id: studentId })
    .select()
    .single()
  if (error) {
    if (error.code === '23505') {
      // Carrera: otra pestaña la creó primero — reutilizarla
      const { data: raced, error: racedError } = await supabase
        .from('conversations')
        .select('*')
        .eq('property_id', propertyId)
        .eq('student_id', studentId)
        .single()
      if (racedError) throw racedError
      return raced
    }
    throw error
  }
  return data
}

export async function getMessages(conversationId: string): Promise<Message[]> {
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at')
  if (error) throw error
  return data
}

export type SendResult = { status: 'sent'; message: Message } | { status: 'blocked' }

/**
 * Envía un mensaje. Si el trigger anti-fuga del servidor lo bloquea, el
 * INSERT no inserta fila (RETURN NULL) y PostgREST devuelve 0 filas: eso es
 * el señal de "bloqueado" — no llega como error.
 */
export async function sendMessage(
  conversationId: string,
  senderId: string,
  content: string,
): Promise<SendResult> {
  const { data, error } = await supabase
    .from('messages')
    .insert({ conversation_id: conversationId, sender_id: senderId, content })
    .select()
  if (error) throw error
  const message = data[0]
  return message ? { status: 'sent', message } : { status: 'blocked' }
}
