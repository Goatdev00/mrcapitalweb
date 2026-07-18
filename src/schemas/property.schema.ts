import { z } from 'zod'
import { LOCALIDADES, SERVICE_OTHER_VALUE } from '@/config/constants'

/** Espejo de los CHECK de la tabla properties (migración 100) */
export const PRICE_MIN_COP = 100_000
export const PRICE_MAX_COP = 20_000_000

export const propertyTypeField = z.enum(['habitacion', 'apartaestudio', 'apartamento'], {
  errorMap: () => ({ message: 'Selecciona el tipo de inmueble' }),
})

export const dateField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida')
  // La regex no valida el calendario ('2026-02-30' pasaría y Postgres
  // devolvería error 22008 en vez de ignorar el filtro corrupto)
  .refine((value) => {
    const [y, m, d] = value.split('-').map(Number)
    const date = new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 0))
    return (
      date.getUTCFullYear() === y && date.getUTCMonth() === (m ?? 1) - 1 && date.getUTCDate() === d
    )
  }, 'Fecha inválida')

/** Postgres char_length() cuenta puntos de código; String.length cuenta UTF-16 */
const codePoints = (value: string) => [...value].length

/**
 * Esquema completo del wizard de publicación. Un solo formulario; cada paso
 * valida su subconjunto de campos con WIZARD_STEP_FIELDS + form.trigger().
 */
export const propertyWizardSchema = z.object({
  // Paso 1 — Datos básicos
  title: z
    .string()
    .trim()
    .max(120, 'Máximo 120 caracteres')
    .refine((v) => codePoints(v) >= 10, 'El título debe tener al menos 10 caracteres'),
  description: z
    .string()
    .trim()
    .max(5000, 'Máximo 5000 caracteres')
    .refine((v) => codePoints(v) >= 30, 'Describe el inmueble con al menos 30 caracteres'),
  propertyType: propertyTypeField,

  // Paso 2 — Ubicación (la dirección y el punto exacto NUNCA se publican)
  locality: z.enum(LOCALIDADES, { errorMap: () => ({ message: 'Selecciona la localidad' }) }),
  neighborhood: z.string().trim().min(2, 'Escribe el barrio').max(60, 'Máximo 60 caracteres'),
  addressPrivate: z
    .string()
    .trim()
    .min(5, 'Escribe la dirección completa')
    .max(160, 'Máximo 160 caracteres'),
  // Privados (solo el equipo de MR CAPITAL y el dueño los ven — nunca públicos)
  unitDetails: z.string().trim().max(120, 'Máximo 120 caracteres').default(''),
  contactPhone: z
    .string()
    .trim()
    .min(7, 'Escribe un celular de contacto válido')
    .max(20, 'Máximo 20 caracteres'),
  lat: z
    .number({ invalid_type_error: 'Marca la ubicación en el mapa' })
    .min(3.7, 'La ubicación debe estar en Bogotá')
    .max(5.2, 'La ubicación debe estar en Bogotá'),
  lng: z
    .number({ invalid_type_error: 'Marca la ubicación en el mapa' })
    .min(-74.9, 'La ubicación debe estar en Bogotá')
    .max(-73.0, 'La ubicación debe estar en Bogotá'),

  // Paso 3 — Precio y condiciones
  priceCop: z
    .number({ invalid_type_error: 'Escribe el canon mensual' })
    .int()
    .min(PRICE_MIN_COP, `El canon mínimo es ${PRICE_MIN_COP.toLocaleString('es-CO')} COP`)
    .max(PRICE_MAX_COP, `El canon máximo es ${PRICE_MAX_COP.toLocaleString('es-CO')} COP`),
  depositCop: z
    .number({ invalid_type_error: 'Escribe un valor válido' })
    .int()
    .min(0)
    .max(PRICE_MAX_COP)
    .nullable(),
  availableFrom: dateField,
  servicesIncluded: z.array(z.string()).default([]),
  // Texto libre para el servicio "Otros" (solo aplica si está seleccionado)
  servicesOther: z.string().trim().max(120, 'Máximo 120 caracteres').default(''),

  // Paso 4 — Reglas y amenities
  amenities: z.array(z.string()).default([]),
  rules: z.array(z.string()).default([]),
})
  .refine(
    (data) =>
      !data.servicesIncluded.includes(SERVICE_OTHER_VALUE) || data.servicesOther.trim().length >= 2,
    { path: ['servicesOther'], message: 'Describe qué otro servicio se incluye' },
  )

export type PropertyWizardInput = z.infer<typeof propertyWizardSchema>

/** Campos que valida cada paso del wizard (form.trigger(fields)) */
export const WIZARD_STEP_FIELDS: ReadonlyArray<ReadonlyArray<keyof PropertyWizardInput>> = [
  ['title', 'description', 'propertyType'],
  ['locality', 'neighborhood', 'addressPrivate', 'unitDetails', 'contactPhone', 'lat', 'lng'],
  ['priceCop', 'depositCop', 'availableFrom', 'servicesIncluded', 'servicesOther'],
  ['amenities', 'rules'],
  [], // Paso 5: fotos (valida por conteo de fotos subidas, no por RHF)
  [], // Paso 6: vista previa
]

/** Filtros de búsqueda — se serializan a la URL para enlaces compartibles */
export const searchFiltersSchema = z.object({
  minPrice: z.number().int().positive().nullable().default(null),
  maxPrice: z.number().int().positive().nullable().default(null),
  localities: z.array(z.enum(LOCALIDADES)).default([]),
  types: z.array(propertyTypeField).default([]),
  universityId: z.string().uuid().nullable().default(null),
  radiusKm: z.number().min(0.5).max(15).default(3),
  amenities: z.array(z.string()).default([]),
  availableBefore: dateField.nullable().default(null),
})

export type SearchFilters = z.infer<typeof searchFiltersSchema>

export const DEFAULT_SEARCH_FILTERS: SearchFilters = searchFiltersSchema.parse({})
