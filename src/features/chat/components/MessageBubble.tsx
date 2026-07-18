import { formatTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Message } from '@/types/domain'

interface MessageBubbleProps {
  message: Message
  /** true si el mensaje lo envió el usuario actual */
  isOwn: boolean
}

export function MessageBubble({ message, isOwn }: MessageBubbleProps) {
  return (
    <div className={cn('flex', isOwn ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[75%] rounded-2xl px-3.5 py-2',
          isOwn
            ? 'rounded-br-sm bg-primary text-primary-foreground'
            : 'rounded-bl-sm bg-muted text-foreground',
        )}
      >
        <p className="text-sm break-words whitespace-pre-wrap">{message.content}</p>
        <time
          dateTime={message.created_at}
          className={cn(
            'mt-0.5 block text-right text-[11px] tabular-nums',
            isOwn ? 'text-primary-foreground/90' : 'text-muted-foreground',
          )}
        >
          {formatTime(message.created_at)}
        </time>
      </div>
    </div>
  )
}
