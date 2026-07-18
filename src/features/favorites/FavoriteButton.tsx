import { Heart } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { ROUTES } from '@/config/constants'
import { useAuth } from '@/features/auth/auth-context'
import { useProfile } from '@/features/auth/useProfile'
import { useFavoriteIds, useToggleFavorite } from '@/features/properties/hooks'
import { cn } from '@/lib/utils'

interface FavoriteButtonProps {
  propertyId: string
  className?: string
}

/**
 * Corazón de favorito. Solo actúa para estudiantes: los anónimos van a login
 * (volviendo aquí después) y los arrendadores no lo ven.
 */
export function FavoriteButton({ propertyId, className }: FavoriteButtonProps) {
  const { session } = useAuth()
  const profileQuery = useProfile()
  const favoriteIdsQuery = useFavoriteIds()
  const toggle = useToggleFavorite()
  const navigate = useNavigate()
  const location = useLocation()

  const role = profileQuery.data?.role
  // Solo anónimos (que van a login) o estudiantes confirmados: la política RLS
  // de favorites exige role='student', así que mientras el perfil carga o si
  // falta el onboarding el botón no debe mostrarse (evita el rechazo del INSERT).
  if (session && role !== 'student') return null

  const isFavorite = favoriteIdsQuery.data?.includes(propertyId) ?? false

  function handleClick(event: React.MouseEvent) {
    // El botón vive dentro de tarjetas que son <Link>: no navegar al alternar
    event.preventDefault()
    event.stopPropagation()
    if (!session) {
      toast.info('Ingresa como estudiante para guardar favoritos')
      navigate(ROUTES.login, { state: { from: location.pathname + location.search } })
      return
    }
    toggle.mutate({ propertyId, isFavorite })
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={isFavorite}
      aria-label={isFavorite ? 'Quitar de favoritos' : 'Guardar en favoritos'}
      className={cn(
        'flex size-9 items-center justify-center rounded-full bg-background/90 shadow-sm transition-transform',
        'hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        className,
      )}
    >
      <Heart
        className={cn(
          'size-5 transition-colors',
          isFavorite ? 'fill-destructive text-destructive' : 'text-foreground',
        )}
        aria-hidden
      />
    </button>
  )
}
