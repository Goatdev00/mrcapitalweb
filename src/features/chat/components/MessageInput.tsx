import { useRef, useState } from 'react'
import { Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { detectContactLeak } from '@/features/chat/anti-leak/detector'
import { BlockedNotice } from '@/features/chat/components/BlockedNotice'
import { useSendMessage } from '@/features/chat/hooks'

const MAX_LENGTH = 2000
const COUNTER_THRESHOLD = 1800
/** ~5 líneas de texto con el padding del Textarea */
const MAX_HEIGHT_PX = 140

interface MessageInputProps {
  conversationId: string
}

/**
 * Entrada de mensajes con doble capa anti-fuga: el detector del cliente
 * bloquea ANTES de llamar a la mutación (feedback inmediato) y, si el
 * trigger del servidor devuelve 'blocked' (backstop), se muestra el mismo
 * aviso. En ambos casos el texto se conserva para que el usuario lo edite.
 */
export function MessageInput({ conversationId }: MessageInputProps) {
  const [value, setValue] = useState('')
  const [blocked, setBlocked] = useState(false)
  // Cambia en CADA bloqueo para re-montar BlockedNotice (vía key) y que el
  // lector de pantalla re-anuncie el role="alert" en bloqueos consecutivos.
  const [blockedNonce, setBlockedNonce] = useState(0)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const sendMessage = useSendMessage(conversationId)

  const block = () => {
    setBlocked(true)
    setBlockedNonce((nonce) => nonce + 1)
  }

  const resize = () => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT_PX)}px`
  }

  const resetHeight = () => {
    const el = textareaRef.current
    if (el) el.style.height = 'auto'
  }

  const handleSend = () => {
    const content = value.trim()
    if (!content || sendMessage.isPending) return

    // Primera capa: detector en el cliente — no llega ni a la mutación
    if (detectContactLeak(content).length > 0) {
      block()
      return
    }

    sendMessage.mutate(content, {
      onSuccess: (result) => {
        if (result.status === 'blocked') {
          // Segunda capa: el trigger del servidor lo rechazó
          block()
          return
        }
        setValue('')
        setBlocked(false)
        resetHeight()
        textareaRef.current?.focus()
      },
    })
  }

  const isEmpty = value.trim().length === 0

  return (
    <form
      className="border-t bg-background p-3"
      onSubmit={(event) => {
        event.preventDefault()
        handleSend()
      }}
    >
      {blocked ? (
        <div className="mb-2">
          <BlockedNotice
            key={blockedNonce}
            id="chat-blocked-notice"
            onDismiss={() => setBlocked(false)}
          />
        </div>
      ) : null}
      {sendMessage.isError && !blocked ? (
        <p role="alert" className="mb-2 text-xs text-destructive">
          No se pudo enviar el mensaje. Revisa tu conexión e inténtalo de nuevo.
        </p>
      ) : null}

      <div className="flex items-end gap-2">
        <Textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(event) => {
            setValue(event.target.value)
            resize()
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              // No enviar texto a medio componer (IME/predictivo/voz)
              if (event.nativeEvent.isComposing) return
              event.preventDefault()
              handleSend()
            }
          }}
          maxLength={MAX_LENGTH}
          placeholder="Escribe un mensaje…"
          aria-label="Mensaje"
          aria-invalid={blocked || undefined}
          aria-describedby={blocked ? 'chat-blocked-notice' : undefined}
          className="field-sizing-fixed max-h-36 min-h-10 flex-1 resize-none overflow-y-auto"
        />
        <Button
          type="submit"
          size="icon"
          aria-label="Enviar mensaje"
          disabled={isEmpty || sendMessage.isPending}
        >
          <Send aria-hidden />
        </Button>
      </div>

      {value.length > COUNTER_THRESHOLD ? (
        <p className="mt-1 text-right text-xs text-muted-foreground" aria-live="polite">
          {value.length}/{MAX_LENGTH}
        </p>
      ) : null}
    </form>
  )
}
