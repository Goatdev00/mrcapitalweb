import type { ComponentType } from 'react'
import { createBrowserRouter } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import { ROUTES } from '@/config/constants'
import AuthCallbackPage from '@/features/auth/pages/AuthCallbackPage'
import LoginPage from '@/features/auth/pages/LoginPage'
import OnboardingPage from '@/features/auth/pages/OnboardingPage'
import RegisterPage from '@/features/auth/pages/RegisterPage'
import LandlordHomePage from '@/features/dashboard/landlord/LandlordHomePage'
import StudentHomePage from '@/features/dashboard/student/StudentHomePage'
import LandingPage from '@/pages/LandingPage'
import NotFoundPage from '@/pages/NotFoundPage'
import {
  PanelRedirect,
  RedirectIfAuthed,
  RequireAdmin,
  RequireAuth,
  RequireOnboarded,
  RequireRole,
} from './guards'

/** Code splitting por ruta: las páginas pesadas (mapa, wizard) cargan bajo demanda */
function lazyPage(importer: () => Promise<{ default: ComponentType }>) {
  return async () => ({ Component: (await importer()).default })
}

export const router = createBrowserRouter([
  { path: ROUTES.authCallback, element: <AuthCallbackPage /> },

  {
    element: <RedirectIfAuthed />,
    children: [
      { path: ROUTES.login, element: <LoginPage /> },
      { path: ROUTES.register, element: <RegisterPage /> },
    ],
  },

  {
    element: <RequireAuth />,
    children: [
      { path: ROUTES.onboarding, element: <OnboardingPage /> },
      { path: ROUTES.panel, element: <PanelRedirect /> },
    ],
  },

  {
    element: <AppShell />,
    children: [
      { path: ROUTES.home, element: <LandingPage /> },
      {
        path: ROUTES.search,
        lazy: lazyPage(() => import('@/features/properties/search/SearchPage')),
      },
      {
        path: ROUTES.property(),
        lazy: lazyPage(() => import('@/features/properties/detail/PropertyDetailPage')),
      },

      {
        element: <RequireAuth />,
        children: [
          {
            element: <RequireAdmin />,
            children: [
              {
                path: ROUTES.admin.review,
                lazy: lazyPage(() => import('@/features/admin/AdminReviewPage')),
              },
              {
                path: ROUTES.admin.marketing,
                lazy: lazyPage(() => import('@/features/admin/AdminMarketingPage')),
              },
              {
                path: ROUTES.admin.marketingPlan(),
                lazy: lazyPage(() => import('@/features/admin/AdminMarketingPlanPage')),
              },
            ],
          },
          {
            element: <RequireOnboarded />,
            children: [
              {
                element: <RequireRole role="student" />,
                children: [
                  { path: ROUTES.student.root, element: <StudentHomePage /> },
                  {
                    path: ROUTES.student.favorites,
                    lazy: lazyPage(() => import('@/features/favorites/FavoritesPage')),
                  },
                  {
                    path: `${ROUTES.student.chats}/:conversationId?`,
                    lazy: lazyPage(() => import('@/features/chat/ChatPage')),
                  },
                  {
                    path: ROUTES.student.contracts,
                    lazy: lazyPage(() => import('@/features/contracts/ContractsPage')),
                  },
                ],
              },
              {
                element: <RequireRole role="landlord" />,
                children: [
                  { path: ROUTES.landlord.root, element: <LandlordHomePage /> },
                  {
                    path: ROUTES.landlord.properties,
                    lazy: lazyPage(
                      () => import('@/features/dashboard/landlord/LandlordPropertiesPage'),
                    ),
                  },
                  {
                    path: ROUTES.landlord.newProperty,
                    lazy: lazyPage(() => import('@/features/properties/wizard/PublishWizardPage')),
                  },
                  {
                    path: ROUTES.landlord.editProperty(),
                    lazy: lazyPage(() => import('@/features/properties/wizard/PublishWizardPage')),
                  },
                  {
                    path: `${ROUTES.landlord.chats}/:conversationId?`,
                    lazy: lazyPage(() => import('@/features/chat/ChatPage')),
                  },
                  {
                    path: ROUTES.landlord.contracts,
                    lazy: lazyPage(() => import('@/features/contracts/ContractsPage')),
                  },
                ],
              },
            ],
          },
        ],
      },

      { path: '*', element: <NotFoundPage /> },
    ],
  },
], {
  // Con dominio propio BASE_URL es '/'; bajo GitHub Pages /<repo>/ el
  // basename alinea el router con el base de Vite (DEPLOY_BASE).
  basename: import.meta.env.BASE_URL,
})
