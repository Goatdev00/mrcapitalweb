import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { LoadingScreen } from '@/components/shared/LoadingScreen'
import { ROUTES } from '@/config/constants'
import { useAuth } from '../auth-context'
import { AuthLayout } from '../components/AuthLayout'

/**
 * Aterrizaje del flujo OAuth. supabase-js intercambia el código de la URL
 * automáticamente (detectSessionInUrl); aquí solo esperamos la sesión y
 * redirigimos. /mi-panel decide entre onboarding y el panel según el rol.
 */
export default function AuthCallbackPage() {
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  const [timedOut, setTimedOut] = useState(false)

  const urlError = new URLSearchParams(window.location.search).get('error_description')

  useEffect(() => {
    if (session) navigate(ROUTES.panel, { replace: true })
  }, [session, navigate])

  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), 10_000)
    return () => clearTimeout(timer)
  }, [])

  if (urlError || (timedOut && !session && !loading)) {
    return (
      <AuthLayout title="No pudimos completar el ingreso">
        <p className="text-sm text-muted-foreground">
          {urlError ?? 'El proceso tardó demasiado o fue cancelado.'}
        </p>
        <Button asChild className="mt-4 w-full">
          <Link to={ROUTES.login}>Volver a intentar</Link>
        </Button>
      </AuthLayout>
    )
  }

  return <LoadingScreen label="Completando el ingreso…" />
}
