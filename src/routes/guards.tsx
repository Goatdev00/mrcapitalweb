import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { LoadingScreen } from '@/components/shared/LoadingScreen'
import { ROUTES, homeForRole } from '@/config/constants'
import { useAuth } from '@/features/auth/auth-context'
import { useProfile } from '@/features/auth/useProfile'
import type { UserRole } from '@/types/domain'

/** Exige sesión; si no hay, envía a login recordando el destino original */
export function RequireAuth() {
  const { session, loading } = useAuth()
  const location = useLocation()

  if (loading) return <LoadingScreen />
  if (!session) {
    return <Navigate to={ROUTES.login} state={{ from: location.pathname }} replace />
  }
  return <Outlet />
}

/** Exige onboarding completado (role asignado) */
export function RequireOnboarded() {
  const profileQuery = useProfile()

  if (profileQuery.isPending) return <LoadingScreen />
  if (profileQuery.isError) {
    return <Navigate to={ROUTES.onboarding} replace />
  }
  if (!profileQuery.data?.role) {
    return <Navigate to={ROUTES.onboarding} replace />
  }
  return <Outlet />
}

/** Exige un rol concreto; si el rol es otro, envía a su panel */
export function RequireRole({ role }: { role: UserRole }) {
  const profileQuery = useProfile()

  if (profileQuery.isPending) return <LoadingScreen />
  const actualRole = profileQuery.data?.role
  if (!actualRole) return <Navigate to={ROUTES.onboarding} replace />
  if (actualRole !== role) return <Navigate to={homeForRole(actualRole)} replace />
  return <Outlet />
}

/** Exige que el usuario sea administrador del equipo MR CAPITAL */
export function RequireAdmin() {
  const profileQuery = useProfile()

  if (profileQuery.isPending) return <LoadingScreen />
  if (!profileQuery.data?.is_admin) return <Navigate to={ROUTES.home} replace />
  return <Outlet />
}

/** Para /login y /registro: un usuario con sesión no debería verlas */
export function RedirectIfAuthed() {
  const { session, loading } = useAuth()

  if (loading) return <LoadingScreen />
  if (session) return <Navigate to={ROUTES.panel} replace />
  return <Outlet />
}

/**
 * /mi-panel — punto único de decisión post-login:
 * sin sesión → login · sin rol → onboarding · con rol → su panel.
 */
export function PanelRedirect() {
  const { session, loading } = useAuth()
  const profileQuery = useProfile()

  if (loading || (session && profileQuery.isPending)) return <LoadingScreen />
  if (!session) return <Navigate to={ROUTES.login} replace />
  const role = profileQuery.data?.role
  if (!role) return <Navigate to={ROUTES.onboarding} replace />
  return <Navigate to={homeForRole(role)} replace />
}
