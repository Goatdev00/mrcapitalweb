import { Link } from 'react-router-dom'
import { Logo } from '@/components/shared/Logo'
import { ROUTES } from '@/config/constants'

/**
 * Pie de página luxury: verde bosque profundo con acentos dorados, donde el
 * wordmark dorado del logo destaca. Texto claro con contraste AA.
 */
export function Footer() {
  return (
    <footer className="bg-primary text-primary-foreground">
      <div className="rule-gold" />
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-3">
          <Logo />
          <p className="text-sm text-primary-foreground/75">
            Vivienda para estudiantes universitarios en Bogotá, con comunicación segura y
            trato directo con el arrendador.
          </p>
        </div>

        <nav aria-label="Enlaces" className="text-sm">
          <h2 className="mb-3 font-semibold tracking-wide text-gold uppercase">Explora</h2>
          <ul className="space-y-2 text-primary-foreground/75">
            <li>
              <Link to={ROUTES.search} className="transition-colors hover:text-gold">
                Buscar vivienda
              </Link>
            </li>
            <li>
              <Link to={ROUTES.register} className="transition-colors hover:text-gold">
                Publicar un inmueble
              </Link>
            </li>
            <li>
              <Link to={ROUTES.login} className="transition-colors hover:text-gold">
                Ingresar
              </Link>
            </li>
          </ul>
        </nav>

        <div className="text-sm">
          <h2 className="mb-3 font-semibold tracking-wide text-gold uppercase">Aviso legal</h2>
          <p className="text-primary-foreground/75">
            MR CAPITAL facilita el encuentro y el acuerdo entre las partes. La formalización
            legal del contrato de arrendamiento (Ley 820 de 2003) es responsabilidad del
            arrendador y del arrendatario.
          </p>
        </div>
      </div>
      <div className="border-t border-primary-foreground/15 py-4 text-center text-xs text-primary-foreground/60">
        © {new Date().getFullYear()} MR CAPITAL · Bogotá, Colombia
      </div>
    </footer>
  )
}
