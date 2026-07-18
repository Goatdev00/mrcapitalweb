import { ShieldAlert, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { BLOCKED_MESSAGE_EXPLANATION } from '@/features/chat/anti-leak/detector'

interface BlockedNoticeProps {
  /** Id del contenedor para enlazarlo desde el input vía aria-describedby */
  id?: string
  onDismiss: () => void
}

/** Aviso de mensaje bloqueado por la política anti-fuga de datos de contacto */
export function BlockedNotice({ id, onDismiss }: BlockedNoticeProps) {
  return (
    <div
      id={id}
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
    >
      <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p className="flex-1">{BLOCKED_MESSAGE_EXPLANATION}</p>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="-mt-1 -mr-1 shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
        onClick={onDismiss}
        aria-label="Descartar aviso"
      >
        <X aria-hidden />
      </Button>
    </div>
  )
}
