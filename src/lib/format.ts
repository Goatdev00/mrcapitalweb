const copFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
})

/** 1500000 → "$ 1.500.000" */
export function formatCOP(value: number): string {
  return copFormatter.format(value)
}

const longDateFormatter = new Intl.DateTimeFormat('es-CO', { dateStyle: 'long' })
const shortDateFormatter = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' })
const timeFormatter = new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit' })

/**
 * Las fechas DATE de Postgres llegan como 'YYYY-MM-DD'; se interpretan como
 * fecha local (no UTC) para evitar el clásico corrimiento de un día.
 */
function parseDate(value: string): Date {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (dateOnly) {
    const [, y, m, d] = dateOnly
    return new Date(Number(y), Number(m) - 1, Number(d))
  }
  return new Date(value)
}

export function formatDateLong(value: string): string {
  return longDateFormatter.format(parseDate(value))
}

export function formatDateShort(value: string): string {
  return shortDateFormatter.format(parseDate(value))
}

export function formatTime(value: string): string {
  return timeFormatter.format(new Date(value))
}

/** "hace 5 min", "hace 2 h", o fecha corta si es más antiguo que una semana */
export function formatRelative(value: string): string {
  const date = new Date(value)
  const diffMs = Date.now() - date.getTime()
  const minutes = Math.floor(diffMs / 60_000)
  if (minutes < 1) return 'ahora'
  if (minutes < 60) return `hace ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `hace ${hours} h`
  const days = Math.floor(hours / 24)
  if (days < 7) return `hace ${days} d`
  return shortDateFormatter.format(date)
}
