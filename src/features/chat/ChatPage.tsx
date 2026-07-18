import { useNavigate, useParams } from 'react-router-dom'
import { MessageCircle } from 'lucide-react'
import { EmptyState } from '@/components/shared/EmptyState'
import { LoadingScreen } from '@/components/shared/LoadingScreen'
import { ROUTES } from '@/config/constants'
import { useProfile } from '@/features/auth/useProfile'
import { ConversationList } from '@/features/chat/components/ConversationList'
import { MessageThread } from '@/features/chat/components/MessageThread'
import { useInboxRealtime } from '@/features/chat/hooks'
import { cn } from '@/lib/utils'

/**
 * Mensajería estilo WhatsApp Web: lista de conversaciones + hilo activo.
 * En desktop conviven los dos paneles; en móvil se muestra uno u otro según
 * haya :conversationId en la URL. La misma página sirve a ambos roles: la
 * base de rutas (estudiante/arrendador) sale del perfil.
 */
export default function ChatPage() {
  const { conversationId } = useParams<{ conversationId: string }>()
  const navigate = useNavigate()
  const { data: profile, isPending } = useProfile()
  // Mantiene la bandeja viva aunque el hilo abierto sea otro (o ninguno)
  useInboxRealtime()

  if (isPending) return <LoadingScreen label="Cargando tus chats…" />

  const role = profile?.role
  // RequireRole garantiza un rol asignado; esto solo cubre el instante de transición
  if (!role) return null

  const routes = role === 'landlord' ? ROUTES.landlord : ROUTES.student

  return (
    <div className="flex h-[calc(100dvh-9rem)] md:h-[calc(100dvh-4rem)]">
      {/* Lista: siempre visible en desktop; en móvil solo sin conversación abierta */}
      <section
        aria-label="Conversaciones"
        className={cn(
          'w-full flex-col border-r md:flex md:w-80 lg:w-96',
          conversationId ? 'hidden' : 'flex',
        )}
      >
        <header className="border-b px-4 py-3">
          <h1 className="text-lg font-semibold tracking-tight">Chats</h1>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <ConversationList
            role={role}
            activeConversationId={conversationId}
            onSelect={(id) => void navigate(routes.chatThread(id))}
          />
        </div>
      </section>

      {/* Hilo: en móvil solo con conversación abierta */}
      <section
        aria-label="Conversación"
        className={cn('min-w-0 flex-1 flex-col md:flex', conversationId ? 'flex' : 'hidden')}
      >
        {conversationId ? (
          <MessageThread
            key={conversationId}
            conversationId={conversationId}
            onBack={() => void navigate(routes.chats)}
          />
        ) : (
          <div className="flex flex-1 items-center justify-center p-6">
            <EmptyState
              icon={MessageCircle}
              title="Selecciona una conversación"
              description="Elige un chat de la lista para ver los mensajes."
            />
          </div>
        )}
      </section>
    </div>
  )
}
