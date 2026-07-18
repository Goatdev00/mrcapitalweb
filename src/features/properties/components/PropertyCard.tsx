import { Link } from 'react-router-dom'
import { CalendarDays, MapPin } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { PROPERTY_TYPE_LABELS, ROUTES } from '@/config/constants'
import { FavoriteButton } from '@/features/favorites/FavoriteButton'
import { formatCOP, formatDateShort } from '@/lib/format'
import { photoUrl } from '@/lib/storage'
import { cn } from '@/lib/utils'
import { useUiStore } from '@/stores/ui.store'
import type { PublicProperty, SearchResult } from '@/types/domain'

interface PropertyCardProps {
  property: PublicProperty | (SearchResult & { distance_km?: number | null })
  /** storage_path de la primera foto (si existe) */
  coverPath?: string
}

export function PropertyCard({ property, coverPath }: PropertyCardProps) {
  const setHighlighted = useUiStore((s) => s.setHighlightedPropertyId)
  // Sincronía inversa mapa→lista: hover en el marcador resalta la tarjeta
  const isHighlighted = useUiStore((s) => s.highlightedPropertyId === property.id)
  const distanceKm = 'distance_km' in property ? property.distance_km : null

  return (
    <Link
      to={ROUTES.property(property.id)}
      onMouseEnter={() => setHighlighted(property.id)}
      onMouseLeave={() => setHighlighted(null)}
      onFocus={() => setHighlighted(property.id)}
      onBlur={() => setHighlighted(null)}
      className={cn(
        'group flex flex-col overflow-hidden rounded-2xl border bg-card transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        isHighlighted && 'shadow-md ring-2 ring-ring',
      )}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
        {coverPath ? (
          <img
            src={photoUrl(coverPath)}
            alt={`Foto de ${property.title}`}
            loading="lazy"
            className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-sm text-foreground/70">
            Sin fotos aún
          </div>
        )}
        <div className="absolute top-2 left-2">
          <Badge variant="secondary" className="bg-background/90">
            {PROPERTY_TYPE_LABELS[property.property_type]}
          </Badge>
        </div>
        <FavoriteButton propertyId={property.id} className="absolute top-2 right-2" />
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <p className="text-lg font-bold text-primary">
          {formatCOP(property.price_cop)}
          <span className="text-sm font-normal text-muted-foreground"> /mes</span>
        </p>
        <h3 className="line-clamp-2 font-semibold text-balance group-hover:text-primary">
          {property.title}
        </h3>
        <p className="flex items-center gap-1 text-sm text-muted-foreground">
          <MapPin className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate">
            {property.neighborhood}, {property.locality}
          </span>
        </p>
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <CalendarDays className="size-3.5" aria-hidden />
            Desde {formatDateShort(property.available_from)}
          </span>
          {typeof distanceKm === 'number' ? (
            <Badge variant="outline">a {distanceKm.toFixed(1)} km del campus</Badge>
          ) : null}
        </div>
      </div>
    </Link>
  )
}

export function PropertyCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border bg-card">
      <Skeleton className="aspect-[4/3] w-full rounded-none" />
      <div className="space-y-2 p-4">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/5" />
      </div>
    </div>
  )
}
