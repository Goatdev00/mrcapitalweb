import { Link } from 'react-router-dom'
import { APP_NAME, ROUTES } from '@/config/constants'
import { cn } from '@/lib/utils'
import logoUrl from '@/assets/logo.png'

/**
 * Wordmark oficial de MR CAPITAL (dorado sobre transparente). Se muestra a una
 * altura controlada; el ancho se ajusta solo (la imagen es apaisada).
 */
export function Logo({ className }: { className?: string }) {
  return (
    <Link
      to={ROUTES.home}
      className={cn(
        'inline-flex shrink-0 items-center rounded-sm outline-offset-4 focus-visible:outline-2 focus-visible:outline-ring',
        className,
      )}
      aria-label={`${APP_NAME} — inicio`}
    >
      <img
        src={logoUrl}
        alt={APP_NAME}
        className="h-5 w-auto shrink-0 object-contain sm:h-7"
        width={6534}
        height={798}
        decoding="async"
      />
    </Link>
  )
}
