import { Link } from 'react-router-dom'
import { Building2, FileText, MessageCircle, PlusCircle, type LucideIcon } from 'lucide-react'
import { ROUTES } from '@/config/constants'
import { useProfile } from '@/features/auth/useProfile'

const SECTIONS: Array<{ to: string; title: string; description: string; icon: LucideIcon }> = [
  {
    to: ROUTES.landlord.newProperty,
    title: 'Publicar un inmueble',
    description: 'Crea una publicación paso a paso con fotos y condiciones',
    icon: PlusCircle,
  },
  {
    to: ROUTES.landlord.properties,
    title: 'Mis inmuebles',
    description: 'Activa, pausa o edita tus publicaciones',
    icon: Building2,
  },
  {
    to: ROUTES.landlord.chats,
    title: 'Bandeja de chats',
    description: 'Conversaciones con estudiantes, agrupadas por inmueble',
    icon: MessageCircle,
  },
  {
    to: ROUTES.landlord.contracts,
    title: 'Contratos',
    description: 'Propuestas enviadas y contratos en curso',
    icon: FileText,
  },
]

export default function LandlordHomePage() {
  const profileQuery = useProfile()
  const firstName = profileQuery.data?.full_name.split(' ')[0] ?? ''

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-2xl font-bold tracking-tight">
        {firstName ? `Hola, ${firstName}` : 'Hola'} 👋
      </h1>
      <p className="mt-1 text-muted-foreground">Administra tus inmuebles y acuerdos desde aquí.</p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {SECTIONS.map((section) => (
          <Link
            key={section.to}
            to={section.to}
            className="group rounded-2xl border bg-card p-6 transition-colors hover:border-primary/50"
          >
            <span className="flex size-11 items-center justify-center rounded-xl bg-accent text-primary">
              <section.icon className="size-5" aria-hidden />
            </span>
            <h2 className="mt-4 font-semibold group-hover:text-primary">{section.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{section.description}</p>
          </Link>
        ))}
      </div>
    </div>
  )
}
