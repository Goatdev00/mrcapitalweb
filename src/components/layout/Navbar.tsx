import { Link, NavLink, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { LineChart, LogOut, Search, ShieldCheck, User } from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Logo } from '@/components/shared/Logo'
import { ROLE_LABELS, ROUTES } from '@/config/constants'
import { useIsAdmin } from '@/features/admin/hooks'
import { signOut } from '@/features/auth/api'
import { useAuth } from '@/features/auth/auth-context'
import { useProfile } from '@/features/auth/useProfile'
import { cn } from '@/lib/utils'

function initialsOf(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'U'
  )
}

const desktopLinkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'rounded-lg px-3 py-2 text-sm font-medium transition-colors',
    isActive ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:text-foreground',
  )

export function Navbar() {
  const { session } = useAuth()
  const profileQuery = useProfile()
  const isAdmin = useIsAdmin()
  const navigate = useNavigate()

  const profile = profileQuery.data
  const role = profile?.role ?? null

  async function handleSignOut() {
    try {
      await signOut()
      toast.success('Cerraste sesión')
      navigate(ROUTES.home)
    } catch {
      toast.error('No se pudo cerrar la sesión')
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-gold/20 bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-4">
        <Logo />

        <nav aria-label="Principal" className="hidden items-center gap-1 md:flex">
          <NavLink to={ROUTES.search} className={desktopLinkClass}>
            <span className="flex items-center gap-1.5">
              <Search className="size-4" aria-hidden />
              Buscar arriendos
            </span>
          </NavLink>
          {role === 'student' ? (
            <>
              <NavLink to={ROUTES.student.favorites} className={desktopLinkClass}>
                Favoritos
              </NavLink>
              <NavLink to={ROUTES.student.chats} className={desktopLinkClass}>
                Chats
              </NavLink>
              <NavLink to={ROUTES.student.contracts} className={desktopLinkClass}>
                Contratos
              </NavLink>
            </>
          ) : null}
          {role === 'landlord' ? (
            <>
              <NavLink to={ROUTES.landlord.properties} className={desktopLinkClass}>
                Mis inmuebles
              </NavLink>
              <NavLink to={ROUTES.landlord.chats} className={desktopLinkClass}>
                Chats
              </NavLink>
              <NavLink to={ROUTES.landlord.contracts} className={desktopLinkClass}>
                Contratos
              </NavLink>
            </>
          ) : null}
        </nav>

        <div className="flex items-center gap-2">
          {session ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  className="rounded-full outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
                  aria-label="Menú de cuenta"
                >
                  <Avatar>
                    <AvatarImage src={profile?.avatar_url ?? undefined} alt="" />
                    <AvatarFallback>{initialsOf(profile?.full_name ?? '')}</AvatarFallback>
                  </Avatar>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <span className="block truncate font-medium">{profile?.full_name || 'Mi cuenta'}</span>
                  {role ? (
                    <span className="block text-xs font-normal text-muted-foreground">
                      {ROLE_LABELS[role]}
                    </span>
                  ) : null}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to={ROUTES.panel}>
                    <User aria-hidden />
                    Mi panel
                  </Link>
                </DropdownMenuItem>
                {isAdmin ? (
                  <>
                    <DropdownMenuItem asChild>
                      <Link to={ROUTES.admin.review}>
                        <ShieldCheck aria-hidden />
                        Revisión
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to={ROUTES.admin.marketing}>
                        <LineChart aria-hidden />
                        Marketing
                      </Link>
                    </DropdownMenuItem>
                  </>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void handleSignOut()}>
                  <LogOut aria-hidden />
                  Cerrar sesión
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm" className="px-2 sm:px-3">
                <Link to={ROUTES.login}>Ingresar</Link>
              </Button>
              <Button asChild size="sm" className="px-3">
                <Link to={ROUTES.register}>
                  Publicar<span className="hidden sm:inline">&nbsp;inmueble</span>
                </Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
