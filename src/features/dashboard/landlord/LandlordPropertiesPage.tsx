import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  Building2,
  KeyRound,
  Loader2,
  MapPin,
  MoreVertical,
  Pause,
  Pencil,
  Play,
  Plus,
  Send,
  Trash2,
  Undo2,
} from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/shared/EmptyState'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { PROPERTY_STATUS_LABELS, ROUTES } from '@/config/constants'
import {
  useMyProperties,
  usePhotosByPropertyIds,
  usePropertyMutations,
} from '@/features/properties/hooks'
import { formatCOP, formatRelative } from '@/lib/format'
import { photoUrl } from '@/lib/storage'
import type { Property, PropertyStatus } from '@/types/domain'

/** Variante visual del Badge por estado; las etiquetas salen de PROPERTY_STATUS_LABELS */
const STATUS_VARIANT: Record<PropertyStatus, 'default' | 'secondary' | 'outline'> = {
  draft: 'secondary',
  in_review: 'outline',
  active: 'default',
  paused: 'outline',
  rented: 'secondary',
}

function PropertyRowSkeleton() {
  return (
    <div className="flex gap-4 rounded-2xl border bg-card p-3 sm:p-4">
      <Skeleton className="h-24 w-28 shrink-0 rounded-xl sm:h-28 sm:w-40" />
      <div className="flex-1 space-y-2 py-1">
        <Skeleton className="h-5 w-20" />
        <Skeleton className="h-4 w-3/5" />
        <Skeleton className="h-4 w-2/5" />
      </div>
    </div>
  )
}

/** Panel del arrendador: listado y gestión de sus publicaciones */
export default function LandlordPropertiesPage() {
  const navigate = useNavigate()
  const propertiesQuery = useMyProperties()
  const properties = propertiesQuery.data ?? []
  const photosQuery = usePhotosByPropertyIds(properties.map((property) => property.id))
  const { setStatus, remove } = usePropertyMutations()
  const [deleteTarget, setDeleteTarget] = useState<Property | null>(null)
  // Id del inmueble con una mutación en vuelo: bloquea su menú y evita dobles envíos
  const [pendingId, setPendingId] = useState<string | null>(null)

  async function changeStatus(property: Property, status: PropertyStatus, successMessage: string) {
    if (pendingId) return
    setPendingId(property.id)
    try {
      await setStatus.mutateAsync({ id: property.id, status })
      toast.success(successMessage)
    } catch {
      toast.error('No se pudo actualizar el estado del inmueble')
    } finally {
      setPendingId(null)
    }
  }

  function handleSubmitForReview(property: Property) {
    const photos = photosQuery.data?.[property.id] ?? []
    if (photos.length === 0) {
      toast.error('Necesitas al menos una foto para enviar a revisión')
      navigate(ROUTES.landlord.editProperty(property.id))
      return
    }
    void changeStatus(property, 'in_review', 'Inmueble enviado a revisión')
  }

  async function confirmDelete() {
    if (!deleteTarget || pendingId) return
    setPendingId(deleteTarget.id)
    try {
      await remove.mutateAsync(deleteTarget.id)
      toast.success('Inmueble eliminado')
    } catch (error) {
      // El guard de la API explica el caso de contratos asociados
      const message = error instanceof Error ? error.message : ''
      toast.error(
        message.includes('contratos') ? message : 'No se pudo eliminar el inmueble',
      )
    } finally {
      setPendingId(null)
      setDeleteTarget(null)
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Mis inmuebles</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Publica, pausa o edita tus inmuebles desde aquí.
          </p>
        </div>
        <Button asChild>
          <Link to={ROUTES.landlord.newProperty}>
            <Plus aria-hidden />
            Publicar inmueble
          </Link>
        </Button>
      </header>

      <div className="mt-8">
        {propertiesQuery.isPending ? (
          <div className="space-y-4">
            <PropertyRowSkeleton />
            <PropertyRowSkeleton />
            <PropertyRowSkeleton />
          </div>
        ) : propertiesQuery.isError ? (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center">
            <p className="text-sm text-destructive">No se pudieron cargar tus inmuebles.</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => void propertiesQuery.refetch()}
            >
              Reintentar
            </Button>
          </div>
        ) : properties.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="Aún no tienes inmuebles"
            description="Publica tu primer inmueble y empieza a recibir mensajes de estudiantes interesados."
            action={
              <Button asChild>
                <Link to={ROUTES.landlord.newProperty}>
                  <Plus aria-hidden />
                  Publicar inmueble
                </Link>
              </Button>
            }
          />
        ) : (
          <ul className="space-y-4">
            {properties.map((property) => {
              const coverPath = photosQuery.data?.[property.id]?.[0]?.storage_path
              const isRowPending = pendingId === property.id
              return (
                <li key={property.id} className="flex gap-4 rounded-2xl border bg-card p-3 sm:p-4">
                  <div className="h-24 w-28 shrink-0 overflow-hidden rounded-xl bg-muted sm:h-28 sm:w-40">
                    {coverPath ? (
                      <img
                        src={photoUrl(coverPath)}
                        alt={`Foto de ${property.title}`}
                        loading="lazy"
                        className="size-full object-cover"
                      />
                    ) : (
                      <div className="flex size-full items-center justify-center text-xs text-foreground/70">
                        Sin fotos
                      </div>
                    )}
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Badge variant={STATUS_VARIANT[property.status]}>
                          {PROPERTY_STATUS_LABELS[property.status]}
                        </Badge>
                        <h2 className="mt-1 truncate font-semibold">{property.title}</h2>
                      </div>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            disabled={isRowPending}
                            aria-label={`Acciones para ${property.title}`}
                          >
                            {isRowPending ? (
                              <Loader2 className="animate-spin" aria-hidden />
                            ) : (
                              <MoreVertical aria-hidden />
                            )}
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {property.status === 'draft' ? (
                            <DropdownMenuItem
                              disabled={photosQuery.isPending || photosQuery.isError}
                              onSelect={() => handleSubmitForReview(property)}
                            >
                              <Send aria-hidden />
                              Enviar a revisión
                            </DropdownMenuItem>
                          ) : null}
                          {property.status === 'in_review' ? (
                            <DropdownMenuItem
                              onSelect={() =>
                                void changeStatus(
                                  property,
                                  'draft',
                                  'Publicación retirada a borrador',
                                )
                              }
                            >
                              <Undo2 aria-hidden />
                              Retirar a borrador
                            </DropdownMenuItem>
                          ) : null}
                          {property.status === 'active' ? (
                            <>
                              <DropdownMenuItem
                                onSelect={() =>
                                  void changeStatus(property, 'paused', 'Publicación pausada')
                                }
                              >
                                <Pause aria-hidden />
                                Pausar
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onSelect={() =>
                                  void changeStatus(
                                    property,
                                    'rented',
                                    'Inmueble marcado como arrendado',
                                  )
                                }
                              >
                                <KeyRound aria-hidden />
                                Marcar arrendado
                              </DropdownMenuItem>
                            </>
                          ) : null}
                          {property.status === 'paused' ? (
                            <>
                              <DropdownMenuItem
                                onSelect={() =>
                                  void changeStatus(property, 'active', 'Publicación reactivada')
                                }
                              >
                                <Play aria-hidden />
                                Reactivar
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onSelect={() =>
                                  void changeStatus(
                                    property,
                                    'rented',
                                    'Inmueble marcado como arrendado',
                                  )
                                }
                              >
                                <KeyRound aria-hidden />
                                Marcar arrendado
                              </DropdownMenuItem>
                            </>
                          ) : null}
                          {property.status === 'rented' ? (
                            <DropdownMenuItem
                              onSelect={() =>
                                void changeStatus(property, 'active', 'Publicación reactivada')
                              }
                            >
                              <Play aria-hidden />
                              Reactivar
                            </DropdownMenuItem>
                          ) : null}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onSelect={() => navigate(ROUTES.landlord.editProperty(property.id))}
                          >
                            <Pencil aria-hidden />
                            Editar
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            variant="destructive"
                            onSelect={() => setDeleteTarget(property)}
                          >
                            <Trash2 aria-hidden />
                            Eliminar
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    <p className="mt-0.5 font-bold text-primary">
                      {formatCOP(property.price_cop)}
                      <span className="text-sm font-normal text-muted-foreground"> /mes</span>
                    </p>
                    <p className="flex items-center gap-1 text-sm text-muted-foreground">
                      <MapPin className="size-3.5 shrink-0" aria-hidden />
                      <span className="truncate">
                        {property.neighborhood}, {property.locality}
                      </span>
                    </p>
                    {property.status === 'draft' && property.review_note ? (
                      <div className="mt-2 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                        <AlertCircle className="mt-px size-3.5 shrink-0" aria-hidden />
                        <span className="min-w-0">
                          <span className="font-semibold">Motivo de la revisión:</span>{' '}
                          {property.review_note}
                        </span>
                      </div>
                    ) : null}
                    <p className="mt-auto pt-1 text-xs text-muted-foreground">
                      Actualizado {formatRelative(property.updated_at)}
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar este inmueble?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? `Se eliminará “${deleteTarget.title}” de forma permanente. Se eliminarán también sus fotos y conversaciones.`
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => void confirmDelete()}>
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
