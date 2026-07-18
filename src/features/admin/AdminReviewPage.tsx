import { useState } from 'react'
import {
  Building2,
  Check,
  ClipboardCheck,
  Home,
  Loader2,
  MapPin,
  Phone,
  X,
} from 'lucide-react'
import { EmptyState } from '@/components/shared/EmptyState'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import {
  AMENITIES,
  HOUSE_RULES,
  PROPERTY_TYPE_LABELS,
  SERVICES,
  SERVICE_OTHER_VALUE,
} from '@/config/constants'
import { useModerateProperty, useReviewQueue } from '@/features/admin/hooks'
import type { ReviewItem } from '@/features/admin/api'
import { formatCOP } from '@/lib/format'
import { photoUrl } from '@/lib/storage'
import type { Json } from '@/types/database.types'

// ─── Catálogos value → label ─────────────────────────────────────────────────

const AMENITY_LABELS: Record<string, string> = Object.fromEntries(
  AMENITIES.map((item) => [item.value, item.label]),
)
const SERVICE_LABELS: Record<string, string> = Object.fromEntries(
  SERVICES.map((item) => [item.value, item.label]),
)
const RULE_LABELS: Record<string, string> = Object.fromEntries(
  HOUSE_RULES.map((item) => [item.value, item.label]),
)

/** Los jsonb llegan como Json: solo aceptamos arreglos de strings */
function toStringArray(value: Json): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string')
}

function initialOf(name: string): string {
  return name.trim().charAt(0).toUpperCase() || 'U'
}

// ─── Subcomponentes ──────────────────────────────────────────────────────────

function ChipSection({
  title,
  values,
  labels,
}: {
  title: string
  values: string[]
  labels: Record<string, string>
}) {
  if (values.length === 0) return null
  return (
    <div>
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </h3>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {values.map((value) => (
          <li key={value}>
            <Badge variant="secondary" className="font-normal">
              {labels[value] ?? value}
            </Badge>
          </li>
        ))}
      </ul>
    </div>
  )
}

function PrivateField({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof MapPin
  label: string
  value: string
}) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className="mt-0.5 size-4 shrink-0 text-gold-deep" aria-hidden />
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="text-sm font-medium break-words">{value}</p>
      </div>
    </div>
  )
}

function ReviewCard({
  item,
  isApproving,
  isBusy,
  onApprove,
  onReject,
}: {
  item: ReviewItem
  isApproving: boolean
  isBusy: boolean
  onApprove: () => void
  onReject: () => void
}) {
  const { property, landlord, photos } = item
  const amenities = toStringArray(property.amenities)
  const services = toStringArray(property.services_included)
  const rules = toStringArray(property.rules)
  const hasOtherService = services.includes(SERVICE_OTHER_VALUE)
  const landlordName = landlord?.full_name ?? 'Usuario'

  return (
    <li className="overflow-hidden rounded-2xl border border-gold/25 bg-card shadow-sm">
      {/* Fotos: scroll horizontal, aspect 4/3 */}
      {photos.length > 0 ? (
        <div className="flex gap-2 overflow-x-auto border-b bg-muted/40 p-3">
          {photos.map((photo) => (
            <img
              key={photo.id}
              src={photoUrl(photo.storage_path)}
              alt=""
              loading="lazy"
              className="aspect-[4/3] h-32 shrink-0 rounded-lg object-cover"
            />
          ))}
        </div>
      ) : (
        <div className="flex items-center justify-center gap-2 border-b bg-muted/40 p-6 text-sm text-muted-foreground">
          <Building2 className="size-4" aria-hidden />
          Sin fotos cargadas
        </div>
      )}

      <div className="space-y-5 p-4 sm:p-5">
        {/* Encabezado */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <Badge variant="secondary">{PROPERTY_TYPE_LABELS[property.property_type]}</Badge>
            <h2 className="font-display mt-1.5 text-xl font-semibold text-balance">
              {property.title}
            </h2>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              {property.neighborhood}, {property.locality}
            </p>
          </div>
          <p className="text-lg font-bold text-primary">
            {formatCOP(property.price_cop)}
            <span className="text-sm font-normal text-muted-foreground"> /mes</span>
          </p>
        </div>

        {/* Arrendador */}
        <div className="flex items-center gap-3 rounded-xl border bg-muted/30 p-3">
          <Avatar>
            {landlord?.avatar_url ? <AvatarImage src={landlord.avatar_url} alt="" /> : null}
            <AvatarFallback>{initialOf(landlordName)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{landlordName}</p>
            <p className="text-xs text-muted-foreground">Arrendador</p>
          </div>
        </div>

        {/* Datos privados para la revisión */}
        <div className="grid gap-3 rounded-xl border border-gold/30 bg-gold/5 p-3.5 sm:grid-cols-2">
          <PrivateField icon={MapPin} label="Dirección exacta" value={property.address_private} />
          {property.unit_details ? (
            <PrivateField
              icon={Home}
              label="Detalles de la unidad"
              value={property.unit_details}
            />
          ) : null}
          {property.contact_phone ? (
            <PrivateField
              icon={Phone}
              label="Celular de contacto"
              value={property.contact_phone}
            />
          ) : null}
        </div>

        {/* Descripción */}
        <div>
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Descripción
          </h3>
          <p className="mt-1.5 text-sm whitespace-pre-line text-foreground/90">
            {property.description}
          </p>
        </div>

        {/* Chips */}
        <div className="space-y-4">
          <ChipSection title="Comodidades" values={amenities} labels={AMENITY_LABELS} />
          <ChipSection title="Servicios incluidos" values={services} labels={SERVICE_LABELS} />
          {hasOtherService && property.services_other ? (
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Otros:</span> {property.services_other}
            </p>
          ) : null}
          <ChipSection title="Reglas de la casa" values={rules} labels={RULE_LABELS} />
        </div>

        {/* Acciones */}
        <div className="flex flex-wrap gap-2 border-t pt-4">
          <Button onClick={onApprove} disabled={isBusy}>
            {isApproving ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : (
              <Check aria-hidden />
            )}
            Aprobar y publicar
          </Button>
          <Button
            variant="outline"
            className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={onReject}
            disabled={isBusy}
          >
            <X aria-hidden />
            Rechazar
          </Button>
        </div>
      </div>
    </li>
  )
}

function ReviewCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border bg-card">
      <div className="flex gap-2 border-b bg-muted/40 p-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="aspect-[4/3] h-32 shrink-0 rounded-lg" />
        ))}
      </div>
      <div className="space-y-4 p-5">
        <Skeleton className="h-6 w-24 rounded-full" />
        <Skeleton className="h-7 w-2/3" />
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-20 w-full rounded-xl" />
        <div className="flex gap-2">
          <Skeleton className="h-9 w-40" />
          <Skeleton className="h-9 w-28" />
        </div>
      </div>
    </div>
  )
}

// ─── Página ──────────────────────────────────────────────────────────────────

export default function AdminReviewPage() {
  const reviewQuery = useReviewQueue()
  const { approve, reject } = useModerateProperty()
  const [rejectTarget, setRejectTarget] = useState<ReviewItem | null>(null)
  const [note, setNote] = useState('')

  const isBusy = approve.isPending || reject.isPending

  function closeRejectDialog() {
    setRejectTarget(null)
    setNote('')
  }

  function handleConfirmReject() {
    if (!rejectTarget) return
    reject.mutate(
      { id: rejectTarget.property.id, note },
      { onSuccess: closeRejectDialog },
    )
  }

  const items = reviewQuery.data ?? []

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <header className="flex flex-wrap items-center gap-3">
        <ClipboardCheck className="size-7 text-gold-deep" aria-hidden />
        <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
          Revisión de publicaciones
        </h1>
        {reviewQuery.isSuccess ? (
          <Badge variant="outline" className="border-gold/40 text-gold-deep">
            {items.length}
          </Badge>
        ) : null}
      </header>
      <p className="mt-1 text-sm text-muted-foreground">
        Revisa los datos privados de cada inmueble antes de aprobarlo y publicarlo.
      </p>

      <div className="mt-8">
        {reviewQuery.isPending ? (
          <div className="space-y-5">
            <ReviewCardSkeleton />
            <ReviewCardSkeleton />
          </div>
        ) : reviewQuery.isError ? (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center">
            <p className="text-sm text-destructive">
              No se pudo cargar la cola de revisión.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => void reviewQuery.refetch()}
            >
              Reintentar
            </Button>
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title="No hay publicaciones pendientes"
            description="Cuando un arrendador envíe un inmueble a revisión, aparecerá aquí para que el equipo lo apruebe o lo devuelva."
          />
        ) : (
          <ul className="space-y-5">
            {items.map((item) => (
              <ReviewCard
                key={item.property.id}
                item={item}
                isApproving={approve.isPending && approve.variables === item.property.id}
                isBusy={isBusy}
                onApprove={() => approve.mutate(item.property.id)}
                onReject={() => {
                  setNote('')
                  setRejectTarget(item)
                }}
              />
            ))}
          </ul>
        )}
      </div>

      <Dialog
        open={rejectTarget !== null}
        onOpenChange={(open) => {
          if (!open) closeRejectDialog()
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rechazar publicación</DialogTitle>
            <DialogDescription>
              El inmueble volverá a borrador para que el arrendador lo corrija y lo reenvíe.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="reject-note">Motivo (opcional, lo verá el arrendador)</Label>
            <Textarea
              id="reject-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Ej.: las fotos no corresponden al inmueble o falta información de la dirección."
              rows={4}
            />
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" disabled={reject.isPending}>
                Cancelar
              </Button>
            </DialogClose>
            <Button
              variant="destructive"
              onClick={handleConfirmReject}
              disabled={reject.isPending}
            >
              {reject.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              Rechazar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
