import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowLeft, FileSignature, Home, MessageCircleOff } from 'lucide-react'
import { EmptyState } from '@/components/shared/EmptyState'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ROUTES } from '@/config/constants'
import { useAuth } from '@/features/auth/auth-context'
import { useProfile } from '@/features/auth/useProfile'
import { MessageBubble } from '@/features/chat/components/MessageBubble'
import { MessageInput } from '@/features/chat/components/MessageInput'
import { PolicyBanner } from '@/features/chat/components/PolicyBanner'
import { useConversation, useConversations, useMessages } from '@/features/chat/hooks'
import { ContractProposalCard } from '@/features/contracts/components/ContractProposalCard'
import { ProposeContractModal } from '@/features/contracts/components/ProposeContractModal'
import { useContractsRealtime, useConversationContracts } from '@/features/contracts/hooks'
import { formatDateLong } from '@/lib/format'
import { photoUrl } from '@/lib/storage'
import { cn } from '@/lib/utils'
import type { ContractStatus, Message } from '@/types/domain'

/** Distancia al fondo (px) por debajo de la cual se considera que el usuario "está abajo" */
const NEAR_BOTTOM_THRESHOLD_PX = 120

/** Estados no terminales: como máximo hay UN contrato abierto por conversación */
const OPEN_CONTRACT_STATUSES: ReadonlySet<ContractStatus> = new Set([
  'proposed',
  'accepted',
  'pending_payment',
  'active',
])

const BUBBLE_SKELETONS = [
  { own: false, width: 'w-56' },
  { own: false, width: 'w-40' },
  { own: true, width: 'w-48' },
  { own: false, width: 'w-64' },
  { own: true, width: 'w-32' },
  { own: true, width: 'w-52' },
] as const

interface DayGroup {
  key: string
  label: string
  messages: Message[]
}

/** Agrupa los mensajes (ya ordenados por fecha) por día local */
function groupByDay(messages: Message[]): DayGroup[] {
  const groups: DayGroup[] = []
  for (const message of messages) {
    const key = new Date(message.created_at).toDateString()
    const last = groups[groups.length - 1]
    if (last && last.key === key) {
      last.messages.push(message)
    } else {
      groups.push({ key, label: formatDateLong(message.created_at), messages: [message] })
    }
  }
  return groups
}

interface MessageThreadProps {
  conversationId: string
  /** Volver a la lista (visible solo en móvil) */
  onBack: () => void
}

export function MessageThread({ conversationId, onBack }: MessageThreadProps) {
  const { user } = useAuth()
  const conversationQuery = useConversation(conversationId)
  const messagesQuery = useMessages(conversationId)
  // La bandeja ya trae contraparte e inmueble enriquecidos; se reutiliza para la cabecera
  const { data: conversations } = useConversations()
  const { data: profile } = useProfile()
  const contractsQuery = useConversationContracts(conversationId)
  useContractsRealtime()
  const [proposeOpen, setProposeOpen] = useState(false)

  const messages = useMemo(() => messagesQuery.data ?? [], [messagesQuery.data])
  const dayGroups = useMemo(() => groupByDay(messages), [messages])

  const scrollRef = useRef<HTMLDivElement>(null)
  const nearBottomRef = useRef(true)
  const prevCountRef = useRef(0)
  const backButtonRef = useRef<HTMLButtonElement>(null)
  const headerRef = useRef<HTMLElement>(null)
  const [hasNewBelow, setHasNewBelow] = useState(false)

  const userId = user?.id

  // Al abrir un hilo (o alternar lista↔hilo en móvil) el foco se quedaría en
  // <body>; lo llevamos al botón "Volver" para no perder el punto de partida.
  useEffect(() => {
    backButtonRef.current?.focus()
  }, [conversationId])

  // Auto-scroll: al fondo en la carga inicial, al enviar un mensaje propio o
  // si el usuario ya estaba cerca del fondo; si está leyendo arriba, aviso flotante.
  useEffect(() => {
    const el = scrollRef.current
    if (!el || messages.length === 0) return
    const previousCount = prevCountRef.current
    prevCountRef.current = messages.length
    if (messages.length === previousCount) return

    const lastMessage = messages[messages.length - 1]
    const lastIsOwn = lastMessage?.sender_id === userId

    if (previousCount === 0) {
      el.scrollTop = el.scrollHeight
    } else if (lastIsOwn || nearBottomRef.current) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
      setHasNewBelow(false)
    } else {
      setHasNewBelow(true)
    }
  }, [messages, userId])

  const handleScroll = () => {
    const el = scrollRef.current
    if (!el) return
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_THRESHOLD_PX
    nearBottomRef.current = near
    if (near) setHasNewBelow(false)
  }

  const scrollToBottom = () => {
    const el = scrollRef.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    setHasNewBelow(false)
  }

  const item = conversations?.find((c) => c.conversation.id === conversationId)
  const property = item?.property ?? null
  const counterpart = item?.counterpart ?? null
  const viewerRole = profile?.role ?? null

  // Contratos de la conversación (orden created_at desc): se muestra el abierto
  // (máximo uno por el índice parcial) o, si todos son terminales, el más reciente
  const contracts = contractsQuery.data ?? []
  const openContract = contracts.find((c) => OPEN_CONTRACT_STATUSES.has(c.status)) ?? null
  const displayedContract = openContract ?? contracts[0] ?? null
  // La bandeja enriquece la cabecera, pero en deep-link o conversación recién
  // creada puede no listarla aún: mostramos placeholders de carga (no textos de
  // "no disponible") hasta que el item exista.
  const headerLoading = !item

  const backButton = (
    <Button
      ref={backButtonRef}
      type="button"
      variant="ghost"
      size="icon-sm"
      className="-ml-1 md:hidden"
      onClick={onBack}
      aria-label="Volver a la lista de chats"
    >
      <ArrowLeft aria-hidden />
    </Button>
  )

  // Conversación inexistente o sin acceso (RLS): maybeSingle devuelve null
  if (conversationQuery.isSuccess && conversationQuery.data === null) {
    return (
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-3 border-b px-3 py-2.5 md:px-4">
          {backButton}
          <p className="text-sm font-semibold">Chat</p>
        </header>
        <div className="flex flex-1 items-center justify-center p-6">
          <EmptyState
            icon={MessageCircleOff}
            title="Conversación no encontrada"
            description="Esta conversación no existe o ya no tienes acceso a ella."
            action={
              <Button type="button" variant="outline" onClick={onBack}>
                Volver a mis chats
              </Button>
            }
          />
        </div>
      </div>
    )
  }

  if (conversationQuery.isError || messagesQuery.isError) {
    return (
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-3 border-b px-3 py-2.5 md:px-4">
          {backButton}
          <p className="text-sm font-semibold">Chat</p>
        </header>
        <div
          role="alert"
          className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center"
        >
          <p className="text-sm text-muted-foreground">No pudimos cargar la conversación.</p>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              void conversationQuery.refetch()
              void messagesQuery.refetch()
            }}
          >
            Reintentar
          </Button>
        </div>
      </div>
    )
  }

  if (conversationQuery.isPending || messagesQuery.isPending) {
    return (
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-3 border-b px-3 py-2.5 md:px-4">
          {backButton}
          <Skeleton className="size-10 shrink-0 rounded-lg" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-48 max-w-full" />
            <Skeleton className="h-3 w-28" />
          </div>
        </header>
        <PolicyBanner />
        <div aria-hidden className="flex-1 space-y-3 overflow-hidden px-4 py-4">
          {BUBBLE_SKELETONS.map((bubble, i) => (
            <Skeleton
              key={i}
              className={cn('h-12 max-w-[75%] rounded-2xl', bubble.width, bubble.own && 'ml-auto')}
            />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <header
        ref={headerRef}
        tabIndex={-1}
        className="flex items-center gap-3 border-b px-3 py-2.5 md:px-4"
      >
        {backButton}
        {headerLoading ? (
          <>
            <Skeleton className="size-10 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <Skeleton className="h-4 w-40 max-w-full" />
              <Skeleton className="h-3 w-24" />
            </div>
          </>
        ) : (
          <>
            {property?.cover_path ? (
              <img
                src={photoUrl(property.cover_path)}
                alt=""
                className="size-10 shrink-0 rounded-lg object-cover"
              />
            ) : (
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <Home className="size-4" aria-hidden />
              </span>
            )}
            <div className="min-w-0 flex-1">
              {property ? (
                <Link
                  to={ROUTES.property(property.property_id)}
                  className="block truncate text-sm font-semibold hover:underline focus-visible:underline"
                >
                  {property.title}
                </Link>
              ) : (
                <p className="truncate text-sm font-semibold">Inmueble no disponible</p>
              )}
              <p className="truncate text-xs text-muted-foreground">
                {counterpart?.full_name ?? 'Usuario'}
              </p>
            </div>
          </>
        )}
        {viewerRole === 'landlord' && conversationQuery.data ? (
          // El span recibe el hover: un botón disabled no dispara el title
          <span
            className="shrink-0"
            title={
              openContract ? 'Ya hay una propuesta abierta en esta conversación' : undefined
            }
          >
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label="Proponer contrato"
              disabled={Boolean(openContract)}
              onClick={() => setProposeOpen(true)}
            >
              <FileSignature aria-hidden />
              <span className="hidden sm:inline">Proponer contrato</span>
            </Button>
          </span>
        ) : null}
      </header>

      <PolicyBanner />

      {displayedContract && viewerRole ? (
        <div className="border-b px-4 py-3">
          <ContractProposalCard contract={displayedContract} viewerRole={viewerRole} />
        </div>
      ) : null}

      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          role="log"
          aria-live="polite"
          aria-label="Mensajes"
          className="h-full overflow-y-auto px-4 py-4"
        >
          {messages.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Este es el inicio de la conversación. Preséntate y pregunta lo que necesites sobre el
              inmueble.
            </p>
          ) : (
            dayGroups.map((group) => (
              <div key={group.key}>
                <div className="my-4 flex justify-center">
                  <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
                    {group.label}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {group.messages.map((message) => (
                    <MessageBubble
                      key={message.id}
                      message={message}
                      isOwn={message.sender_id === userId}
                    />
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        {hasNewBelow ? (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="absolute bottom-3 left-1/2 -translate-x-1/2 shadow-md"
            onClick={scrollToBottom}
          >
            <ArrowDown aria-hidden />
            Mensajes nuevos
          </Button>
        ) : null}
      </div>

      <MessageInput conversationId={conversationId} />

      {viewerRole === 'landlord' && conversationQuery.data ? (
        <ProposeContractModal
          conversation={conversationQuery.data}
          defaultRentCop={property?.price_cop}
          open={proposeOpen}
          onOpenChange={setProposeOpen}
          onCloseAutoFocus={(event) => {
            // Tras enviar la propuesta, el botón disparador queda disabled
            // (hay contrato abierto) y Radix dejaría el foco en <body>: lo
            // llevamos a la cabecera del hilo, un destino siempre presente.
            event.preventDefault()
            headerRef.current?.focus()
          }}
        />
      ) : null}
    </div>
  )
}
