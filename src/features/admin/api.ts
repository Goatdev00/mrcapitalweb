import { supabase } from '@/lib/supabase'
import type { Property, PropertyPhoto, PublicProfile } from '@/types/domain'

/** Inmueble en revisión enriquecido para el panel de admin */
export interface ReviewItem {
  property: Property
  landlord: PublicProfile | null
  photos: PropertyPhoto[]
}

/**
 * Publicaciones pendientes de revisión. La RLS solo devuelve filas a un admin
 * (properties_select_admin); incluye los campos privados (dirección exacta,
 * # de apartamento, celular de contacto) que el equipo necesita para revisar.
 */
export async function getPropertiesForReview(): Promise<ReviewItem[]> {
  const { data: properties, error } = await supabase
    .from('properties')
    .select('*')
    .eq('status', 'in_review')
    .order('updated_at', { ascending: true })
  if (error) throw error
  if (properties.length === 0) return []

  const landlordIds = [...new Set(properties.map((p) => p.landlord_id))]
  const propertyIds = properties.map((p) => p.id)

  const [profilesResult, photosResult] = await Promise.all([
    supabase.from('profiles_public').select('*').in('id', landlordIds),
    supabase.from('property_photos').select('*').in('property_id', propertyIds).order('position'),
  ])
  if (profilesResult.error) throw profilesResult.error
  if (photosResult.error) throw photosResult.error

  const profilesById = new Map(profilesResult.data.map((p) => [p.id, p]))
  const photosByProperty = new Map<string, PropertyPhoto[]>()
  for (const photo of photosResult.data) {
    const list = photosByProperty.get(photo.property_id) ?? []
    list.push(photo)
    photosByProperty.set(photo.property_id, list)
  }

  return properties.map((property) => ({
    property,
    landlord: profilesById.get(property.landlord_id) ?? null,
    photos: photosByProperty.get(property.id) ?? [],
  }))
}

/** Aprueba: la publicación pasa a 'active' y queda visible al público. */
export async function approveProperty(id: string): Promise<void> {
  const { error } = await supabase
    .from('properties')
    .update({ status: 'active', review_note: null })
    .eq('id', id)
  if (error) throw error
}

/**
 * Rechaza: vuelve a 'draft' (el arrendador puede corregir y reenviar) con una
 * nota opcional que el dueño verá al editar.
 */
export async function rejectProperty(id: string, note: string): Promise<void> {
  const { error } = await supabase
    .from('properties')
    .update({ status: 'draft', review_note: note.trim() || null })
    .eq('id', id)
  if (error) throw error
}
