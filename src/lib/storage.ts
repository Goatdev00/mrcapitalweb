import imageCompression from 'browser-image-compression'
import { supabase } from '@/lib/supabase'

export const PHOTOS_BUCKET = 'property-photos'
export const MAX_PHOTOS_PER_PROPERTY = 10

/** URL pública de una foto a partir de su storage_path */
export function photoUrl(storagePath: string): string {
  return supabase.storage.from(PHOTOS_BUCKET).getPublicUrl(storagePath).data.publicUrl
}

/**
 * Comprime en el cliente antes de subir: webp, máx 1600 px, ~0.8 MB.
 * El bucket rechaza archivos > 5 MB; con esta compresión nunca nos acercamos.
 */
export async function compressPhoto(file: File): Promise<File> {
  return imageCompression(file, {
    maxWidthOrHeight: 1600,
    maxSizeMB: 0.8,
    fileType: 'image/webp',
    initialQuality: 0.82,
    useWebWorker: true,
  })
}

/**
 * Sube una foto comprimida al bucket bajo la convención <property_id>/<uuid>.webp
 * (el primer segmento ancla la autorización de la política de Storage) y
 * registra la fila en property_photos. Devuelve la fila creada.
 */
export async function uploadPropertyPhoto(propertyId: string, file: File, position: number) {
  const compressed = await compressPhoto(file)
  const storagePath = `${propertyId}/${crypto.randomUUID()}.webp`

  const { error: uploadError } = await supabase.storage
    .from(PHOTOS_BUCKET)
    .upload(storagePath, compressed, { contentType: 'image/webp', upsert: false })
  if (uploadError) throw uploadError

  const { data, error } = await supabase
    .from('property_photos')
    .insert({ property_id: propertyId, storage_path: storagePath, position })
    .select()
    .single()
  if (error) {
    // La fila falló: no dejar el objeto huérfano en el bucket
    await supabase.storage.from(PHOTOS_BUCKET).remove([storagePath])
    throw error
  }
  return data
}

export async function deletePropertyPhoto(photoId: string, storagePath: string) {
  const { error } = await supabase.from('property_photos').delete().eq('id', photoId)
  if (error) throw error
  const { error: removeError } = await supabase.storage.from(PHOTOS_BUCKET).remove([storagePath])
  if (removeError) {
    // La fila ya no existe (la foto desapareció de la publicación); el objeto
    // huérfano es un problema de limpieza, no un fallo que deba ver el usuario.
    console.warn('No se pudo eliminar el objeto de Storage:', storagePath, removeError)
  }
}

/** Persiste el nuevo orden (position = índice en el arreglo) */
export async function reorderPropertyPhotos(photoIdsInOrder: string[]) {
  const results = await Promise.all(
    photoIdsInOrder.map((id, index) =>
      supabase.from('property_photos').update({ position: index }).eq('id', id),
    ),
  )
  const failed = results.find((r) => r.error)
  if (failed?.error) throw failed.error
}
