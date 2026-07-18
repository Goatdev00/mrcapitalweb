import { Link } from 'react-router-dom'
import { Construction } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/config/constants'

interface ComingSoonPageProps {
  title: string
  phase: string
  description: string
}

/** Marcador temporal para rutas cuyo desarrollo llega en una fase posterior */
export function ComingSoonPage({ title, phase, description }: ComingSoonPageProps) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-accent text-primary">
        <Construction className="size-7" aria-hidden />
      </span>
      <h1 className="mt-6 text-2xl font-bold tracking-tight">{title}</h1>
      <p className="mt-1 text-xs font-semibold tracking-widest text-primary uppercase">{phase}</p>
      <p className="mt-3 text-muted-foreground">{description}</p>
      <Button asChild variant="outline" className="mt-8">
        <Link to={ROUTES.home}>Volver al inicio</Link>
      </Button>
    </div>
  )
}
