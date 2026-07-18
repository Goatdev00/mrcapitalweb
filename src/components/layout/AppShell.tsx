import { Outlet } from 'react-router-dom'
import { Footer } from './Footer'
import { MobileNav } from './MobileNav'
import { Navbar } from './Navbar'

/** Estructura común: navbar fija, contenido, footer y navegación móvil */
export function AppShell() {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Saltar al contenido
      </a>
      <Navbar />
      {/* pb extra en móvil para no quedar debajo de la MobileNav */}
      <main id="contenido" tabIndex={-1} className="flex-1 pb-20 outline-none md:pb-0">
        <Outlet />
      </main>
      <Footer />
      <MobileNav />
    </div>
  )
}
