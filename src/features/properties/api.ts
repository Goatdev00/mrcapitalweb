import { supabase } from '@/lib/supabase'
import type { SearchFilters, PropertyWizardInput } from '@/schemas/property.schema'
import type { Property, PropertyPhoto, PropertyStatus, PublicProperty, SearchResult } from '@/types/domain'

// ─────────────────────────────────────────────────────────────────────────────
// Búsqueda pública
// ─────────────────────────────────────────────────────────────────────────────

export async function searchProperties(filters: SearchFilters): Promise<SearchResult[]> {
  const { data, error } = await supabase.rpc('search_properties', {
    p_min_price: filters.minPrice,
    p_max_price: filters.maxPrice,
    p_localities: filters.localities.length > 0 ? filters.localities : null,
    p_types: filters.types.length > 0 ? filters.types : null,
    p_university_id: filters.universityId,
    p_radius_km: filters.radiusKm,
    p_available_before: filters.availableBefore,
    p_amenities: filters.amenities.length > 0 ? filters.amenities : null,
  })
  if (error) throw error
  return data
}

export async function getPublicProperty(id: string): Promise<PublicProperty | null> {
  const { data, error } = await supabase
    .from('properties_public')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  return data
}

/** Fotos de varios inmuebles a la vez (para las tarjetas de resultados) */
export async function getPhotosByPropertyIds(
  propertyIds: string[],
): Promise<Record<string, PropertyPhoto[]>> {
  if (propertyIds.length === 0) return {}
  const { data, error } = await supabase
    .from('property_photos')
    .select('*')
    .in('property_id', propertyIds)
    .order('position')
    .order('created_at') // desempate determinista si un reorden parcial dejó posiciones repetidas
  if (error) throw error
  const grouped: Record<string, PropertyPhoto[]> = {}
  for (const photo of data) {
    ;(grouped[photo.property_id] ??= []).push(photo)
  }
  return grouped
}

export async function getPropertyPhotos(propertyId: string): Promise<PropertyPhoto[]> {
  const { data, error } = await supabase
    .from('property_photos')
    .select('*')
    .eq('property_id', propertyId)
    .order('position')
    .order('created_at')
  if (error) throw error
  return data
}

// ─────────────────────────────────────────────────────────────────────────────
// CRUD del arrendador (RLS: solo sus propias filas)
// ─────────────────────────────────────────────────────────────────────────────

export async function getMyProperties(): Promise<Property[]> {
  const { data, error } = await supabase
    .from('properties')
    .select('*')
    .order('updated_at', { ascending: false })
  if (error) throw error
  return data
}

/** Fila base completa de un inmueble propio (para editar en el wizard) */
export async function getMyProperty(id: string): Promise<Property | null> {
  const { data, error } = await supabase.from('properties').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  return data
}

function wizardToRow(landlordId: string, input: PropertyWizardInput) {
  const includesOther = input.servicesIncluded.includes('otros')
  return {
    landlord_id: landlordId,
    title: input.title,
    description: input.description,
    property_type: input.propertyType,
    price_cop: input.priceCop,
    deposit_cop: input.depositCop,
    locality: input.locality,
    neighborhood: input.neighborhood,
    address_private: input.addressPrivate,
    unit_details: input.unitDetails.trim() || null,
    contact_phone: input.contactPhone.trim(),
    services_other: includesOther ? input.servicesOther.trim() || null : null,
    lat: input.lat,
    lng: input.lng,
    amenities: input.amenities,
    rules: input.rules,
    services_included: input.servicesIncluded,
    available_from: input.availableFrom,
  }
}

/** Crea el borrador (status 'draft' por defecto en la BD) */
export async function createDraftProperty(
  landlordId: string,
  input: PropertyWizardInput,
): Promise<Property> {
  const { data, error } = await supabase
    .from('properties')
    .insert(wizardToRow(landlordId, input))
    .select()
    .single()
  if (error) throw error
  return data
}

export async function updateProperty(
  id: string,
  landlordId: string,
  input: PropertyWizardInput,
): Promise<Property> {
  const { data, error } = await supabase
    .from('properties')
    .update(wizardToRow(landlordId, input))
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function setPropertyStatus(id: string, status: PropertyStatus): Promise<Property> {
  const { data, error } = await supabase
    .from('properties')
    .update({ status })
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function deleteProperty(id: string): Promise<void> {
  // Un inmueble con contratos no puede eliminarse (FK RESTRICT). Comprobarlo
  // ANTES de tocar Storage: si no, el DELETE fallaría al final con las fotos
  // ya borradas — inmueble mutilado.
  const { count, error: contractsError } = await supabase
    .from('contracts')
    .select('id', { count: 'exact', head: true })
    .eq('property_id', id)
  if (contractsError) throw contractsError
  if ((count ?? 0) > 0) {
    throw new Error(
      'Este inmueble tiene contratos asociados y no puede eliminarse. Márcalo como arrendado o pausado.',
    )
  }

  // Los objetos del bucket deben borrarse ANTES que la fila: la política de
  // DELETE de Storage ancla en properties.landlord_id, así que tras borrar la
  // fila los archivos quedarían huérfanos, públicos e imborrables para siempre.
  const { data: photos, error: photosError } = await supabase
    .from('property_photos')
    .select('storage_path')
    .eq('property_id', id)
  if (photosError) throw photosError

  if (photos.length > 0) {
    const { error: removeError } = await supabase.storage
      .from('property-photos')
      .remove(photos.map((p) => p.storage_path))
    if (removeError) throw removeError
  }

  const { error } = await supabase.from('properties').delete().eq('id', id)
  if (error) throw error
}

// ─────────────────────────────────────────────────────────────────────────────
// Favoritos (RLS: solo el estudiante dueño)
// ─────────────────────────────────────────────────────────────────────────────

export async function getFavoriteIds(): Promise<string[]> {
  const { data, error } = await supabase.from('favorites').select('property_id')
  if (error) throw error
  return data.map((f) => f.property_id)
}

export async function addFavorite(studentId: string, propertyId: string): Promise<void> {
  const { error } = await supabase
    .from('favorites')
    .insert({ student_id: studentId, property_id: propertyId })
  // 23505 = ya era favorito (doble clic); no es un error para el usuario
  if (error && error.code !== '23505') throw error
}

export async function removeFavorite(propertyId: string): Promise<void> {
  const { error } = await supabase.from('favorites').delete().eq('property_id', propertyId)
  if (error) throw error
}

/** Inmuebles favoritos con sus datos públicos (solo los que siguen activos) */
export async function getFavoriteProperties(): Promise<PublicProperty[]> {
  const ids = await getFavoriteIds()
  if (ids.length === 0) return []
  const { data, error } = await supabase.from('properties_public').select('*').in('id', ids)
  if (error) throw error
  return data
}
