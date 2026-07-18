import { ShieldCheck } from 'lucide-react'
import { CHAT_POLICY_MESSAGE } from '@/config/constants'

/** Recordatorio persistente de la política de comunicación dentro de la plataforma */
export function PolicyBanner() {
  return (
    <div
      role="note"
      className="flex items-center gap-2 bg-accent px-4 py-2 text-xs text-accent-foreground"
    >
      <ShieldCheck className="size-4 shrink-0" aria-hidden />
      <p>{CHAT_POLICY_MESSAGE}</p>
    </div>
  )
}
