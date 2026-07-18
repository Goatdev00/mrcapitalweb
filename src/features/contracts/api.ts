import { supabase } from '@/lib/supabase'
import type { ConversationPropertyCard } from '@/features/chat/api'
import type { ContractProposalInput } from '@/schemas/contract.schema'
import type { Contract, ContractStatus, Conversation, PublicProfile } from '@/types/domain'

/** Contrato enriquecido para los paneles */
export interface ContractListItem {
  contract: Contract
  /** La otra parte (estudiante para el arrendador y viceversa) */
  counterpart: PublicProfile | null
  /** Tarjeta segura del inmueble (RPC definer, funciona aunque no esté activo) */
  property: ConversationPropertyCard | null
}

/**
 * Contratos del usuario actual (RLS devuelve solo los suyos), enriquecidos
 * reutilizando conversation_property_cards (cada contrato referencia su
 * conversación) y el perfil público de la contraparte.
 */
export async function getContracts(currentUserId: string): Promise<ContractListItem[]> {
  const { data: contracts, error } = await supabase
    .from('contracts')
    .select('*')
    .order('updated_at', { ascending: false })
  if (error) throw error
  if (contracts.length === 0) return []

  const conversationIds = [...new Set(contracts.map((c) => c.conversation_id))]
  const counterpartIds = [
    ...new Set(
      contracts.map((c) => (c.student_id === currentUserId ? c.landlord_id : c.student_id)),
    ),
  ]

  const [cardsResult, profilesResult] = await Promise.all([
    supabase.rpc('conversation_property_cards', { p_conversation_ids: conversationIds }),
    supabase.from('profiles_public').select('*').in('id', counterpartIds),
  ])
  if (cardsResult.error) throw cardsResult.error
  if (profilesResult.error) throw profilesResult.error

  const cardsByConversation = new Map(cardsResult.data.map((card) => [card.conversation_id, card]))
  const profilesById = new Map(profilesResult.data.map((p) => [p.id, p]))

  return contracts.map((contract) => ({
    contract,
    counterpart:
      profilesById.get(
        contract.student_id === currentUserId ? contract.landlord_id : contract.student_id,
      ) ?? null,
    property: cardsByConversation.get(contract.conversation_id) ?? null,
  }))
}

/** Contratos de una conversación (para la sección de propuestas del chat) */
export async function getContractsByConversation(conversationId: string): Promise<Contract[]> {
  const { data, error } = await supabase
    .from('contracts')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

/**
 * El arrendador propone un contrato desde el chat. Los ids salen de la
 * conversación; el trigger valida coherencia (partes/inmueble) y el índice
 * parcial garantiza máximo un contrato abierto por conversación (23505).
 */
export async function createProposal(
  conversation: Conversation,
  input: ContractProposalInput,
): Promise<Contract> {
  const { data, error } = await supabase
    .from('contracts')
    .insert({
      property_id: conversation.property_id,
      landlord_id: conversation.landlord_id,
      student_id: conversation.student_id,
      conversation_id: conversation.id,
      monthly_rent_cop: input.monthlyRentCop,
      duration_months: input.durationMonths,
      start_date: input.startDate,
    })
    .select()
    .single()
  if (error) throw error
  return data
}

/**
 * Cambia el estado de un contrato. Las transiciones válidas y QUIÉN puede
 * ejecutarlas las controla el trigger contracts_before_update; aquí solo se
 * traduce el error a un mensaje útil.
 */
export async function updateContractStatus(id: string, status: ContractStatus): Promise<Contract> {
  const { data, error } = await supabase
    .from('contracts')
    .update({ status })
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  return data
}

/** Datos privados del inmueble revelados por un contrato accepted/pending_payment/active */
export interface RevealedProperty {
  id: string
  title: string
  address_private: string
  lat: number
  lng: number
  neighborhood: string
  locality: string
}

/**
 * Dirección exacta del inmueble. La RLS de properties solo entrega la fila a
 * un estudiante con contrato en estado accepted/pending_payment/active (o al
 * dueño): este es el mecanismo de "revelado" — sin contrato válido devuelve null.
 */
export async function getRevealedProperty(propertyId: string): Promise<RevealedProperty | null> {
  const { data, error } = await supabase
    .from('properties')
    .select('id, title, address_private, lat, lng, neighborhood, locality')
    .eq('id', propertyId)
    .maybeSingle()
  if (error) throw error
  return data
}
