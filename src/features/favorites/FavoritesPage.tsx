import { Link } from 'react-router-dom'
import { Heart } from 'lucide-react'
import { EmptyState } from '@/components/shared/EmptyState'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/config/constants'
import { PropertyCard, PropertyCardSkeleton } from '@/features/properties/components/PropertyCard'
import { useFavoriteProperties, usePhotosByPropertyIds } from '@/features/properties/hooks'

const GRID_CLASS = 'mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3'

/**
 * Favoritos del estudiante. Solo aparecen los inmuebles que siguen activos:
 * si el arrendador pausó o arrendó uno, la vista pública ya no lo devuelve.
 */
export default function FavoritesPage() {
  const favoritesQuery = useFavoriteProperties()
  const properties = favoritesQuery.data ?? []
  const photosQuery = usePhotosByPropertyIds(properties.map((p) => p.id))
  const photosById = photosQuery.data ?? {}

  const isLoading = favoritesQuery.isPending

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Mis favoritos</h1>
      <p className="mt-1 text-muted-foreground" aria-live="polite">
        {isLoading
          ? 'Cargando tus favoritos…'
          : properties.length === 0
            ? 'Los inmuebles que guardes aparecerán aquí'
            : `${properties.length} ${properties.length === 1 ? 'inmueble guardado' : 'inmuebles guardados'}`}
      </p>

      {isLoading ? (
        <div className={GRID_CLASS}>
          {Array.from({ length: 6 }, (_, i) => (
            <PropertyCardSkeleton key={i} />
          ))}
        </div>
      ) : properties.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            icon={Heart}
            title="Aún no guardas favoritos"
            description="Toca el corazón en cualquier inmueble para guardarlo aquí y compararlo con calma después."
            action={
              <Button asChild>
                <Link to={ROUTES.search}>Explorar inmuebles</Link>
              </Button>
            }
          />
        </div>
      ) : (
        <div className={GRID_CLASS}>
          {properties.map((property) => (
            <PropertyCard
              key={property.id}
              property={property}
              coverPath={photosById[property.id]?.[0]?.storage_path}
            />
          ))}
        </div>
      )}
    </div>
  )
}
