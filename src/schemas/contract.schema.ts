import { z } from 'zod'
import { commissionFor } from '@/config/constants'
import { PRICE_MAX_COP, PRICE_MIN_COP, dateField } from './property.schema'

/** Fecha local YYYY-MM-DD de hoy (las DATE de Postgres no llevan zona) */
export function todayISO(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

/**
 * Propuesta de contrato (la crea el arrendador desde el chat).
 * Espejo de los CHECK de la tabla contracts: canon en el rango permitido,
 * duración solo 6 o 12 meses, inicio no pasado (el trigger lo re-valida).
 */
export const contractProposalSchema = z.object({
  monthlyRentCop: z
    .number({ invalid_type_error: 'Escribe el canon mensual' })
    .int()
    .min(PRICE_MIN_COP, `El canon mínimo es ${PRICE_MIN_COP.toLocaleString('es-CO')} COP`)
    .max(PRICE_MAX_COP, `El canon máximo es ${PRICE_MAX_COP.toLocaleString('es-CO')} COP`),
  durationMonths: z.union([z.literal(6), z.literal(12)], {
    errorMap: () => ({ message: 'Elige la duración del contrato' }),
  }),
  startDate: dateField.refine(
    (value) => value >= todayISO(),
    'La fecha de inicio no puede ser pasada',
  ),
})

export type ContractProposalInput = z.infer<typeof contractProposalSchema>

/** Comisión de la plataforma para una propuesta (espejo de commission_cop) */
export function proposalCommission(input: Pick<ContractProposalInput, 'monthlyRentCop' | 'durationMonths'>): number {
  return commissionFor(input.monthlyRentCop, input.durationMonths)
}
