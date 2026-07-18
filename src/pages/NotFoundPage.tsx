import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/config/constants'

export default function NotFoundPage() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
      <p className="text-7xl font-extrabold text-primary">404</p>
      <h1 className="mt-4 text-2xl font-bold tracking-tight">Esta página no existe</h1>
      <p className="mt-3 text-muted-foreground">
        Puede que el enlace esté mal escrito o que el inmueble ya no esté publicado.
      </p>
      <div className="mt-8 flex gap-3">
        <Button asChild>
          <Link to={ROUTES.search}>Buscar vivienda</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to={ROUTES.home}>Ir al inicio</Link>
        </Button>
      </div>
    </div>
  )
}
