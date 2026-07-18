import { Link } from 'react-router-dom'
import { Home, MessageCircle } from 'lucide-react'
import { EmptyState } from '@/components/shared/EmptyState'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ROUTES } from '@/config/constants'
import type { ConversationListItem } from '@/features/chat/api'
import { useConversations } from '@/features/chat/hooks'
import { formatRelative } from '@/lib/format'
import { photoUrl } from '@/lib/storage'
import { cn } from '@/lib/utils'
import type { PropertyStatus, UserRole } from '@/types/domain'

/** Etiqueta visible cuando el anuncio ya no está activo (el estudiante debe saberlo) */
const STATUS_LABELS: Partial<Record<PropertyStatus, string>> = {
  paused: 'Pausado',
  rented: 'Arrendado',
  draft: 'No publicado',
}

interface ConversationListProps {
  role: UserRole
  activeConversationId?: string
  onSelect: (conversationId: string) => void
}

/**
 * Bandeja de conversaciones. Para el estudiante es una lista plana ordenada
 * por actividad; para el arrendador se agrupa por inmueble con encabezados
 * sticky (varias conversaciones por anuncio).
 */
export function ConversationList({ role, activeConversationId, onSelect }: ConversationListProps) {
  const { data, isPending, isError, refetch } = useConversations()

  if (isPending) {
    return (
      <div aria-hidden className="divide-y">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3">
            <Skeleton className="size-12 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    )
  }

  if (isError) {
    return (
      <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
        <p className="text-sm text-muted-foreground">No pudimos cargar tus conversaciones.</p>
        <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>
          Reintentar
        </Button>
      </div>
    )
  }

  const items = data ?? []

  if (items.length === 0) {
    return (
      <div className="p-4">
        {role === 'student' ? (
          <EmptyState
            icon={MessageCircle}
            title="Aún no tienes conversaciones"
            description="Encuentra un inmueble que te guste y escríbele al arrendador desde el detalle."
            action={
              <Button asChild>
                <Link to={ROUTES.search}>Busca tu vivienda</Link>
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={MessageCircle}
            title="Aún no tienes conversaciones"
            description="Cuando un estudiante te escriba, aparecerá aquí."
          />
        )}
      </div>
    )
  }

  if (role === 'landlord') {
    const groups = groupByProperty(items)
    return (
      <div>
        {groups.map((group) => (
          <section key={group.key} aria-label={group.title}>
            <h2 className="sticky top-0 z-10 border-b bg-background/95 px-4 py-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase backdrop-blur">
              {group.title}
            </h2>
            <ul className="divide-y">
              {group.items.map((item) => (
                <ConversationRow
                  key={item.conversation.id}
                  item={item}
                  active={item.conversation.id === activeConversationId}
                  onSelect={onSelect}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    )
  }

  return (
    <ul className="divide-y">
      {items.map((item) => (
        <ConversationRow
          key={item.conversation.id}
          item={item}
          active={item.conversation.id === activeConversationId}
          onSelect={onSelect}
        />
      ))}
    </ul>
  )
}

interface PropertyGroup {
  key: string
  title: string
  items: ConversationListItem[]
}

/** Agrupa preservando el orden por actividad: el grupo hereda la posición de su conversación más reciente */
function groupByProperty(items: ConversationListItem[]): PropertyGroup[] {
  const groups = new Map<string, PropertyGroup>()
  for (const item of items) {
    const key = item.property?.property_id ?? 'sin-inmueble'
    const existing = groups.get(key)
    if (existing) {
      existing.items.push(item)
    } else {
      groups.set(key, {
        key,
        title: item.property?.title ?? 'Inmueble no disponible',
        items: [item],
      })
    }
  }
  return [...groups.values()]
}

interface ConversationRowProps {
  item: ConversationListItem
  active: boolean
  onSelect: (conversationId: string) => void
}

function ConversationRow({ item, active, onSelect }: ConversationRowProps) {
  const { conversation, counterpart, property } = item
  const statusLabel = property ? STATUS_LABELS[property.property_status] : undefined

  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(conversation.id)}
        aria-current={active ? 'true' : undefined}
        className={cn(
          'flex w-full items-center gap-3 px-4 py-3 text-left transition-colors outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
          active && 'bg-accent',
        )}
      >
        {property?.cover_path ? (
          <img
            src={photoUrl(property.cover_path)}
            alt=""
            loading="lazy"
            className="size-12 shrink-0 rounded-lg object-cover"
          />
        ) : (
          <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <Home className="size-5" aria-hidden />
          </span>
        )}

        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate text-sm font-medium">
              {property?.title ?? 'Inmueble no disponible'}
            </span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {formatRelative(conversation.last_message_at ?? conversation.created_at)}
            </span>
          </span>
          <span className="mt-0.5 flex items-center justify-between gap-2">
            <span className="truncate text-sm text-muted-foreground">
              {counterpart?.full_name ?? 'Usuario'}
            </span>
            {statusLabel ? <Badge variant="secondary">{statusLabel}</Badge> : null}
          </span>
        </span>
      </button>
    </li>
  )
}
