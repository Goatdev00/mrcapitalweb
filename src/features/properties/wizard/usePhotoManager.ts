import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { propertyKeys, usePropertyPhotos } from '@/features/properties/hooks'
import {
  MAX_PHOTOS_PER_PROPERTY,
  deletePropertyPhoto,
  reorderPropertyPhotos,
  uploadPropertyPhoto,
} from '@/lib/storage'
import type { PropertyPhoto } from '@/types/domain'

export interface PhotoManager {
  /** Fotos ordenadas por posición (la primera es la portada) */
  photos: PropertyPhoto[]
  isLoading: boolean
  isUploading: boolean
  /** 0–100 mientras isUploading es true */
  uploadProgress: number
  /** true mientras se elimina o reordena una foto */
  isBusy: boolean
  maxPhotos: number
  canAddMore: boolean
  addFiles: (files: FileList | readonly File[]) => Promise<void>
  removePhoto: (photo: PropertyPhoto) => Promise<void>
  movePhoto: (photoId: string, direction: 'up' | 'down') => Promise<void>
}

/**
 * Gestiona las fotos de un inmueble: subida con compresión, listado,
 * borrado y reordenamiento. Requiere un propertyId ya persistido
 * (el borrador se crea al entrar al paso de fotos del wizard).
 */
export function usePhotoManager(propertyId: string | null): PhotoManager {
  const queryClient = useQueryClient()
  const photosQuery = usePropertyPhotos(propertyId ?? undefined)
  const [isUploading, setIsUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [isBusy, setIsBusy] = useState(false)

  const photos = photosQuery.data ?? []

  async function invalidate() {
    if (!propertyId) return
    await queryClient.invalidateQueries({ queryKey: propertyKeys.photos(propertyId) })
    // Las portadas del panel "Mis inmuebles" usan la consulta por lotes
    await queryClient.invalidateQueries({ queryKey: ['properties', 'photos-batch'] })
  }

  async function addFiles(fileList: FileList | readonly File[]) {
    if (!propertyId || isUploading || isBusy) return
    const files = Array.from(fileList).filter((file) => file.type.startsWith('image/'))
    if (files.length === 0) return

    const remaining = MAX_PHOTOS_PER_PROPERTY - photos.length
    if (remaining <= 0) {
      toast.error(`Máximo ${MAX_PHOTOS_PER_PROPERTY} fotos por inmueble`)
      return
    }
    const accepted = files.slice(0, remaining)
    if (accepted.length < files.length) {
      toast.warning(
        `Solo se subirán ${accepted.length} de ${files.length} fotos: el máximo es ${MAX_PHOTOS_PER_PROPERTY}`,
      )
    }

    // Posiciones nuevas a continuación de la mayor existente (evita choques tras borrados)
    const basePosition = photos.reduce((max, photo) => Math.max(max, photo.position), -1) + 1

    setIsUploading(true)
    setUploadProgress(4)
    let uploaded = 0
    try {
      for (const [index, file] of accepted.entries()) {
        await uploadPropertyPhoto(propertyId, file, basePosition + index)
        uploaded += 1
        setUploadProgress(Math.round((uploaded / accepted.length) * 100))
      }
      toast.success(uploaded === 1 ? 'Foto subida' : `${uploaded} fotos subidas`)
    } catch {
      toast.error(
        uploaded > 0
          ? `Se subieron ${uploaded} fotos, pero una falló. Intenta de nuevo.`
          : 'No se pudo subir la foto. Intenta de nuevo.',
      )
    } finally {
      setIsUploading(false)
      setUploadProgress(0)
      await invalidate()
    }
  }

  async function removePhoto(photo: PropertyPhoto) {
    if (isBusy || isUploading) return
    setIsBusy(true)
    try {
      await deletePropertyPhoto(photo.id, photo.storage_path)
      toast.success('Foto eliminada')
    } catch {
      toast.error('No se pudo eliminar la foto')
    } finally {
      setIsBusy(false)
      await invalidate()
    }
  }

  async function movePhoto(photoId: string, direction: 'up' | 'down') {
    if (!propertyId || isBusy || isUploading) return
    const index = photos.findIndex((photo) => photo.id === photoId)
    if (index < 0) return
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= photos.length) return

    const current = photos[index]
    const neighbor = photos[targetIndex]
    if (!current || !neighbor) return

    const reordered = [...photos]
    reordered[index] = neighbor
    reordered[targetIndex] = current

    // Actualización optimista para respuesta inmediata en la UI
    queryClient.setQueryData<PropertyPhoto[]>(
      propertyKeys.photos(propertyId),
      reordered.map((photo, position) => ({ ...photo, position })),
    )

    setIsBusy(true)
    try {
      await reorderPropertyPhotos(reordered.map((photo) => photo.id))
    } catch {
      toast.error('No se pudieron reordenar las fotos')
    } finally {
      setIsBusy(false)
      await invalidate()
    }
  }

  return {
    photos,
    isLoading: photosQuery.isLoading,
    isUploading,
    uploadProgress,
    isBusy,
    maxPhotos: MAX_PHOTOS_PER_PROPERTY,
    canAddMore: photos.length < MAX_PHOTOS_PER_PROPERTY,
    addFiles,
    removePhoto,
    movePhoto,
  }
}
