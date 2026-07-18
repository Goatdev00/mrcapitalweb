import { useState } from 'react'
import { ChevronLeft, ChevronRight, ImageOff } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { photoUrl } from '@/lib/storage'
import { cn } from '@/lib/utils'
import type { PropertyPhoto } from '@/types/domain'

interface PhotoGalleryProps {
  photos: PropertyPhoto[]
  /** Título del inmueble, para los textos alternativos */
  title: string
}

/**
 * Galería del detalle: imagen principal 16/10, flechas, tira de miniaturas
 * navegable con teclado y Dialog para ver la foto ampliada.
 */
export function PhotoGallery({ photos, title }: PhotoGalleryProps) {
  const [activeIndex, setActiveIndex] = useState(0)
  const [zoomOpen, setZoomOpen] = useState(false)

  // El índice puede quedar fuera de rango si la lista se encoge tras un refetch:
  // derivamos un índice efectivo clampado usado por todos los consumidores.
  const safeIndex = Math.max(0, Math.min(activeIndex, photos.length - 1))
  const activePhoto = photos[safeIndex]

  if (photos.length === 0 || !activePhoto) {
    return (
      <div className="flex aspect-[16/10] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed bg-muted text-foreground/70">
        <ImageOff className="size-8" aria-hidden />
        <p className="text-sm">Este inmueble aún no tiene fotos</p>
      </div>
    )
  }

  const goPrev = () => setActiveIndex((safeIndex - 1 + photos.length) % photos.length)
  const goNext = () => setActiveIndex((safeIndex + 1) % photos.length)

  function handleKeyDown(event: React.KeyboardEvent) {
    if (photos.length < 2) return
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      goPrev()
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      goNext()
    }
  }

  const arrowClass =
    'absolute top-1/2 -translate-y-1/2 flex size-9 items-center justify-center rounded-full bg-background/90 shadow-sm transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

  return (
    <div onKeyDown={handleKeyDown} aria-label={`Galería de fotos de ${title}`} role="group">
      <div className="relative overflow-hidden rounded-2xl bg-muted">
        <button
          type="button"
          onClick={() => setZoomOpen(true)}
          aria-label={`Ver ampliada la foto ${safeIndex + 1} de ${photos.length}`}
          className="block w-full cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <img
            src={photoUrl(activePhoto.storage_path)}
            alt={`Foto ${safeIndex + 1} de ${photos.length} de ${title}`}
            className="aspect-[16/10] w-full object-cover"
          />
        </button>

        {photos.length > 1 ? (
          <>
            <button type="button" onClick={goPrev} aria-label="Foto anterior" className={cn(arrowClass, 'left-3')}>
              <ChevronLeft className="size-5" aria-hidden />
            </button>
            <button type="button" onClick={goNext} aria-label="Foto siguiente" className={cn(arrowClass, 'right-3')}>
              <ChevronRight className="size-5" aria-hidden />
            </button>
            <span
              className="absolute right-3 bottom-3 rounded-full bg-black/60 px-2.5 py-0.5 text-xs font-medium text-white"
              aria-hidden
            >
              {safeIndex + 1} / {photos.length}
            </span>
          </>
        ) : null}
      </div>

      {photos.length > 1 ? (
        <ul className="mt-2 flex gap-2 overflow-x-auto pb-1" aria-label="Miniaturas">
          {photos.map((photo, index) => (
            <li key={photo.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setActiveIndex(index)}
                aria-label={`Ver foto ${index + 1} de ${photos.length}`}
                aria-current={index === safeIndex ? 'true' : undefined}
                className={cn(
                  'block h-16 w-24 overflow-hidden rounded-lg border-2 transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  index === safeIndex
                    ? 'border-primary'
                    : 'border-transparent opacity-60 hover:opacity-100',
                )}
              >
                <img
                  src={photoUrl(photo.storage_path)}
                  alt=""
                  loading="lazy"
                  className="size-full object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <Dialog open={zoomOpen} onOpenChange={setZoomOpen}>
        <DialogContent className="p-2 sm:max-w-4xl" aria-describedby={undefined}>
          <DialogTitle className="sr-only">Foto ampliada de {title}</DialogTitle>
          <div className="relative">
            <img
              src={photoUrl(activePhoto.storage_path)}
              alt={`Foto ${safeIndex + 1} de ${photos.length} de ${title}, ampliada`}
              className="max-h-[80vh] w-full rounded-lg object-contain"
            />
            {photos.length > 1 ? (
              <>
                <button type="button" onClick={goPrev} aria-label="Foto anterior" className={cn(arrowClass, 'left-3')}>
                  <ChevronLeft className="size-5" aria-hidden />
                </button>
                <button type="button" onClick={goNext} aria-label="Foto siguiente" className={cn(arrowClass, 'right-3')}>
                  <ChevronRight className="size-5" aria-hidden />
                </button>
              </>
            ) : null}
          </div>
          <p aria-live="polite" className="sr-only">
            Foto {safeIndex + 1} de {photos.length}
          </p>
        </DialogContent>
      </Dialog>
    </div>
  )
}
