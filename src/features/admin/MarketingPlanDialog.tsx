import { useRef, useState } from 'react'
import { Loader2, TriangleAlert, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useUpsertMarketingPlan } from '@/features/admin/hooks'
import { MONTH_OPTIONS, formatPlanMonth, planKeyFor } from '@/features/admin/marketing'

/** Tope defensivo para el HTML del plan (los planes reales pesan ~90 KB). */
const MAX_BYTES = 8 * 1024 * 1024

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Claves de los meses que ya tienen plan (para avisar si se reemplaza). */
  existingKeys: Set<string>
}

function currentMonth(): number {
  return new Date().getMonth() + 1
}
function currentYear(): number {
  return new Date().getFullYear()
}

export function MarketingPlanDialog({ open, onOpenChange, existingKeys }: Props) {
  const upsert = useUpsertMarketingPlan()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [month, setMonth] = useState<number>(currentMonth)
  const [year, setYear] = useState<number>(currentYear)
  const [html, setHtml] = useState('')
  const [fileName, setFileName] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState(false)

  const trimmed = html.trim()
  const htmlError =
    trimmed.length === 0
      ? 'Sube el archivo .html del plan o pega su contenido.'
      : !trimmed.includes('<')
        ? 'El contenido no parece HTML (no encontramos etiquetas).'
        : trimmed.length > MAX_BYTES
          ? 'El documento es demasiado grande (máx. 8 MB).'
          : null
  const yearError = year < 2024 || year > 2100 ? 'Año fuera de rango (2024–2100).' : null

  const key = planKeyFor(year, month)
  const isReplace = existingKeys.has(key)
  const sizeKb = trimmed.length > 0 ? Math.max(1, Math.round(trimmed.length / 1024)) : 0

  function reset() {
    setMonth(currentMonth())
    setYear(currentYear())
    setHtml('')
    setFileName(null)
    setSubmitted(false)
  }

  function handleOpenChange(next: boolean) {
    if (!next && !upsert.isPending) reset()
    onOpenChange(next)
  }

  async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    // Permitir re-elegir el mismo archivo después.
    event.target.value = ''
    if (!file) return
    const text = await file.text()
    setHtml(text)
    setFileName(file.name)
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setSubmitted(true)
    if (htmlError || yearError) return
    upsert.mutate(
      { year, month, html: trimmed },
      {
        onSuccess: () => {
          reset()
          onOpenChange(false)
        },
      },
    )
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Agregar plan de un mes</DialogTitle>
          <DialogDescription>
            Elige el mes y sube (o pega) el HTML del plan. Aparecerá como un recuadro en Marketing.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="plan-mes">Mes</Label>
              <Select value={String(month)} onValueChange={(value) => setMonth(Number(value))}>
                <SelectTrigger id="plan-mes" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MONTH_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={String(option.value)}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="plan-anio">Año</Label>
              <Input
                id="plan-anio"
                type="number"
                inputMode="numeric"
                min={2024}
                max={2100}
                value={year}
                onChange={(event) => setYear(Number(event.target.value))}
              />
              {submitted && yearError ? (
                <p className="text-xs text-destructive">{yearError}</p>
              ) : null}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="plan-html">Documento HTML del plan</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload aria-hidden />
                Subir .html
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".html,.htm,text/html"
                className="hidden"
                onChange={(event) => void handleFile(event)}
              />
            </div>
            <Textarea
              id="plan-html"
              value={html}
              onChange={(event) => {
                setHtml(event.target.value)
                setFileName(null)
              }}
              placeholder="Pega aquí el HTML del plan, o usa «Subir .html»."
              rows={6}
              className="max-h-52 font-mono text-xs"
            />
            <p className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="truncate">
                {fileName ? `Archivo: ${fileName}` : 'Documento autónomo (se muestra tal cual).'}
              </span>
              {sizeKb > 0 ? <span className="shrink-0">{sizeKb} KB</span> : null}
            </p>
            {submitted && htmlError ? <p className="text-xs text-destructive">{htmlError}</p> : null}
          </div>

          {isReplace ? (
            <div className="flex items-start gap-2 rounded-lg border border-gold/40 bg-gold/5 p-3 text-xs text-gold-deep">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                Ya existe un plan para <strong>{formatPlanMonth(year, month)}</strong>. Al guardar,
                se reemplazará su contenido.
              </span>
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={upsert.isPending}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={upsert.isPending}>
              {upsert.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              {isReplace ? 'Reemplazar plan' : 'Agregar plan'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
