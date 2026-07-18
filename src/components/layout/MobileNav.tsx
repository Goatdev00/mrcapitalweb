import { NavLink } from 'react-router-dom'
import { Building2, FileText, Heart, MessageCircle, Search } from 'lucide-react'
import { ROUTES } from '@/config/constants'
import { useProfile } from '@/features/auth/useProfile'
import { cn } from '@/lib/utils'

interface NavItem {
  to: string
  label: string
  icon: typeof Search
}

const STUDENT_ITEMS: NavItem[] = [
  { to: ROUTES.search, label: 'Arriendos', icon: Search },
  { to: ROUTES.student.favorites, label: 'Favoritos', icon: Heart },
  { to: ROUTES.student.chats, label: 'Chats', icon: MessageCircle },
  { to: ROUTES.student.contracts, label: 'Contratos', icon: FileText },
]

const LANDLORD_ITEMS: NavItem[] = [
  { to: ROUTES.landlord.properties, label: 'Inmuebles', icon: Building2 },
  { to: ROUTES.landlord.chats, label: 'Chats', icon: MessageCircle },
  { to: ROUTES.landlord.contracts, label: 'Contratos', icon: FileText },
]

/** Barra inferior fija, solo móvil y solo para usuarios con rol asignado */
export function MobileNav() {
  const profileQuery = useProfile()
  const role = profileQuery.data?.role

  if (!role) return null
  const items = role === 'student' ? STUDENT_ITEMS : LANDLORD_ITEMS

  return (
    <nav
      aria-label="Navegación móvil"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur md:hidden"
    >
      <ul className="grid auto-cols-fr grid-flow-col">
        {items.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium',
                  isActive ? 'text-primary' : 'text-muted-foreground',
                )
              }
            >
              <item.icon className="size-5" aria-hidden />
              {item.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
