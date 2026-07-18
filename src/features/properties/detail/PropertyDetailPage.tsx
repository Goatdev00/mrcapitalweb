import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, CalendarDays, MapPin, MessageCircle, SearchX } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/shared/EmptyState'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import {
  AMENITIES,
  CHAT_POLICY_MESSAGE,
  HOUSE_RULES,
  PROPERTY_TYPE_LABELS,
  ROUTES,
  SERVICES,
} from '@/config/constants'
import { useAuth } from '@/features/auth/auth-context'
import { useProfile } from '@/features/auth/useProfile'
import { useStartConversation } from '@/features/chat/hooks'
import { FavoriteButton } from '@/features/favorites/FavoriteButton'
import { usePropertyPhotos, usePublicProperty } from '@/features/properties/hooks'
import { formatCOP, formatDateLong } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import type { Json } from '@/types/database.types'
import type { PublicProperty } from '@/types/domain'
import { PhotoGallery } from './PhotoGallery'
import { ZoneMap } from './ZoneMap'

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

// ─── Componentes internos ────────────────────────────────────────────────────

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
    <section>
      <h2 className="text-lg font-semibold">{title}</h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        {values.map((value) => (
          <li key={value}>
            <Badge variant="secondary" className="px-3 py-1 text-sm font-normal">
              {labels[value] ?? value}
            </Badge>
          </li>
        ))}
      </ul>
    </section>
  )
}

function PriceInfo({ property, large }: { property: PublicProperty; large?: boolean }) {
  return (
    <div>
      <p className={large ? 'text-3xl font-bold text-primary' : 'text-2xl font-bold text-primary'}>
        {formatCOP(property.price_cop)}
        <span className="text-sm font-normal text-muted-foreground"> /mes</span>
      </p>
      {property.deposit_cop != null && property.deposit_cop > 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">
          Depósito: {formatCOP(property.deposit_cop)}
        </p>
      ) : null}
      <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
        <CalendarDays className="size-4 shrink-0" aria-hidden />
        Disponible desde {formatDateLong(property.available_from)}
      </p>
    </div>
  )
}

function DetailSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <Skeleton className="h-9 w-44" />
      <div className="mt-4 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div>
          <Skeleton className="aspect-[16/10] w-full rounded-2xl" />
          <div className="mt-2 flex gap-2">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-16 w-24 rounded-lg" />
            ))}
          </div>
          <Skeleton className="mt-6 h-6 w-28 rounded-full" />
          <Skeleton className="mt-3 h-8 w-3/4" />
          <Skeleton className="mt-3 h-5 w-48" />
          <Skeleton className="mt-8 h-28 w-full rounded-2xl" />
          <Skeleton className="mt-8 h-64 w-full rounded-2xl" />
        </div>
        <div className="hidden lg:block">
          <Skeleton className="h-56 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  )
}

// ─── Página ──────────────────────────────────────────────────────────────────

export default function PropertyDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { session } = useAuth()
  const profileQuery = useProfile()

  const propertyQuery = usePublicProperty(id)
  const startConversation = useStartConversation()
  const photosQuery = usePropertyPhotos(id)

  const landlordId = propertyQuery.data?.landlord_id
  const landlordQuery = useQuery({
    queryKey: ['profiles-public', landlordId] as const,
    enabled: Boolean(landlordId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles_public')
        .select('*')
        .eq('id', landlordId!)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })

  const notFound = (
    <div className="mx-auto max-w-2xl px-4 py-16">
      <EmptyState
        icon={SearchX}
        title="Este inmueble no está disponible"
        description="Puede que el arrendador lo haya pausado o que ya esté arrendado. Explora otras opciones cerca de tu universidad."
        action={
          <Button asChild>
            <Link to={ROUTES.search}>Ver otros inmuebles</Link>
          </Button>
        }
      />
    </div>
  )

  if (!id || propertyQuery.isError) return notFound
  if (propertyQuery.isPending || photosQuery.isPending) return <DetailSkeleton />

  const property = propertyQuery.data
  if (property === null) return notFound

  const photos = photosQuery.data ?? []
  const amenities = toStringArray(property.amenities)
  const services = toStringArray(property.services_included)
  const rules = toStringArray(property.rules)
  const landlord = landlordQuery.data
  const isLandlord = profileQuery.data?.role === 'landlord'

  function handleStartConversation() {
    if (!session) {
      toast.info('Ingresa como estudiante para contactar al arrendador')
      navigate(ROUTES.login, { state: { from: location.pathname + location.search } })
      return
    }
    // El perfil aún no cargó: no decidir todavía (evita expulsar a onboarding
    // a un estudiante ya válido en una carga fría).
    if (profileQuery.isPending) return
    if (profileQuery.data?.role !== 'student') {
      toast.info('Completa tu perfil de estudiante para contactar al arrendador')
      navigate(ROUTES.onboarding)
      return
    }
    startConversation.mutate(property!.id, {
      onSuccess: (conversation) => navigate(ROUTES.student.chatThread(conversation.id)),
      onError: () => toast.error('No se pudo iniciar la conversación. Inténtalo de nuevo.'),
    })
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 pb-28 lg:pb-12">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link to={ROUTES.search}>
          <ArrowLeft aria-hidden />
          Volver a la búsqueda
        </Link>
      </Button>

      <div className="mt-4 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Columna principal */}
        <div className="min-w-0">
          <PhotoGallery photos={photos} title={property.title} />

          <div className="mt-6 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <Badge variant="secondary">{PROPERTY_TYPE_LABELS[property.property_type]}</Badge>
              <h1 className="mt-2 text-2xl font-bold tracking-tight text-balance sm:text-3xl">
                {property.title}
              </h1>
              <p className="mt-2 flex items-center gap-1.5 text-muted-foreground">
                <MapPin className="size-4 shrink-0" aria-hidden />
                {property.neighborhood}, {property.locality}
              </p>
            </div>
            <FavoriteButton propertyId={property.id} className="mt-1 shrink-0 border" />
          </div>

          {/* Precio en el flujo solo en móvil; en desktop vive en el aside */}
          <div className="mt-6 rounded-2xl border bg-card p-4 lg:hidden">
            <PriceInfo property={property} />
          </div>

          <section className="mt-8">
            <h2 className="text-lg font-semibold">Descripción</h2>
            <p className="mt-3 whitespace-pre-line text-muted-foreground">{property.description}</p>
          </section>

          <div className="mt-8 space-y-8">
            <ChipSection title="Comodidades" values={amenities} labels={AMENITY_LABELS} />
            <ChipSection title="Servicios incluidos" values={services} labels={SERVICE_LABELS} />
            <ChipSection title="Reglas de la casa" values={rules} labels={RULE_LABELS} />
          </div>

          <section className="mt-8">
            <h2 className="text-lg font-semibold">Ubicación</h2>
            <ZoneMap className="mt-3" lat={property.lat_approx} lng={property.lng_approx} />
          </section>

          <section className="mt-8">
            <h2 className="text-lg font-semibold">Publicado por</h2>
            <div className="mt-3 flex items-center gap-3">
              {landlordQuery.isPending ? (
                <>
                  <Skeleton className="size-10 rounded-full" />
                  <Skeleton className="h-4 w-36" />
                </>
              ) : landlord ? (
                <>
                  <Avatar size="lg">
                    {landlord.avatar_url ? (
                      <AvatarImage src={landlord.avatar_url} alt="" />
                    ) : null}
                    <AvatarFallback>{landlord.full_name.charAt(0).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="font-medium">{landlord.full_name}</p>
                    <p className="text-sm text-muted-foreground">Arrendador</p>
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Arrendador de la plataforma</p>
              )}
            </div>
          </section>
        </div>

        {/* Aside sticky (solo desktop) */}
        <aside className="hidden lg:block">
          <div className="sticky top-24 rounded-2xl border bg-card p-6">
            <PriceInfo property={property} large />
            {!isLandlord ? (
              <>
                <Button
                  className="mt-6 w-full"
                  size="lg"
                  onClick={handleStartConversation}
                  disabled={startConversation.isPending || profileQuery.isPending}
                >
                  <MessageCircle aria-hidden />
                  Iniciar conversación
                </Button>
                <Separator className="my-4" />
                <p className="text-xs text-muted-foreground">{CHAT_POLICY_MESSAGE}</p>
              </>
            ) : null}
          </div>
        </aside>
      </div>

      {/* Barra CTA fija (solo móvil) */}
      {!isLandlord ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
            <p className="min-w-0">
              <span className="block truncate text-lg font-bold text-primary">
                {formatCOP(property.price_cop)}
              </span>
              <span className="text-xs text-muted-foreground">/mes</span>
            </p>
            <Button onClick={handleStartConversation} disabled={startConversation.isPending}>
              <MessageCircle aria-hidden />
              Iniciar conversación
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
