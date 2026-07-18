import { useRef } from 'react'
import { ArrowDown, ArrowUp, ImagePlus, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { photoUrl } from '@/lib/storage'
import type { PhotoManager } from '../usePhotoManager'

interface StepPhotosProps {
  manager: PhotoManager
}

/** Paso 5 — Subida, orden y borrado de fotos (el borrador ya está persistido) */
export function StepPhotos({ manager }: StepPhotosProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const { photos } = manager
  const actionsDisabled = manager.isBusy || manager.isUploading

  return (
    <section className="space-y-6" aria-labelledby="step-photos-title">
      <div>
        <h2 id="step-photos-title" className="text-lg font-semibold">
          Fotos
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Sube hasta {manager.maxPhotos} fotos; la primera será la portada de la publicación. Se
          necesita mínimo 1 foto para publicar.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(event) => {
            const files = event.target.files
            if (files && files.length > 0) {
              void manager.addFiles(files)
            }
            event.target.value = ''
          }}
        />
        <Button
          type="button"
          variant="outline"
          onClick={() => fileInputRef.current?.click()}
          disabled={!manager.canAddMore || actionsDisabled}
        >
          <ImagePlus aria-hidden />
          Agregar fotos
        </Button>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {photos.length} de {manager.maxPhotos} fotos
        </p>
      </div>

      {manager.isUploading ? (
        <div className="space-y-2" role="status" aria-live="polite">
          <p className="text-sm text-muted-foreground">Comprimiendo y subiendo fotos…</p>
          <Progress value={manager.uploadProgress} aria-label="Progreso de subida de fotos" />
        </div>
      ) : null}

      {manager.isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Skeleton className="aspect-[4/3] rounded-xl" />
          <Skeleton className="aspect-[4/3] rounded-xl" />
          <Skeleton className="aspect-[4/3] rounded-xl" />
        </div>
      ) : photos.length === 0 ? (
        <div
          className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground"
          role="note"
        >
          Aún no has subido fotos. Recuerda: necesitas <strong>mínimo 1 foto</strong> para publicar
          tu inmueble.
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((photo, index) => (
            <li key={photo.id} className="overflow-hidden rounded-xl border bg-card">
              <div className="relative aspect-[4/3] bg-muted">
                <img
                  src={photoUrl(photo.storage_path)}
                  alt={`Foto ${index + 1} del inmueble`}
                  loading="lazy"
                  className="size-full object-cover"
                />
                {index === 0 ? <Badge className="absolute top-2 left-2">Portada</Badge> : null}
              </div>
              <div className="flex items-center justify-between gap-1 p-1.5">
                <div className="flex gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Mover la foto ${index + 1} una posición hacia adelante`}
                    disabled={index === 0 || actionsDisabled}
                    onClick={() => void manager.movePhoto(photo.id, 'up')}
                  >
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Mover la foto ${index + 1} una posición hacia atrás`}
                    disabled={index === photos.length - 1 || actionsDisabled}
                    onClick={() => void manager.movePhoto(photo.id, 'down')}
                  >
                    <ArrowDown aria-hidden />
                  </Button>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="text-destructive hover:text-destructive"
                  aria-label={`Eliminar la foto ${index + 1}`}
                  disabled={actionsDisabled}
                  onClick={() => void manager.removePhoto(photo)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
