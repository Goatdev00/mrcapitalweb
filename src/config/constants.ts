import type { PropertyStatus, PropertyType, UserRole } from '@/types/domain'

export const APP_NAME = 'MR CAPITAL'

/** Debe coincidir con el CHECK de properties.locality en la migración 100 */
export const LOCALIDADES = [
  'Usaquén',
  'Chapinero',
  'Santa Fe',
  'San Cristóbal',
  'Usme',
  'Tunjuelito',
  'Bosa',
  'Kennedy',
  'Fontibón',
  'Engativá',
  'Suba',
  'Barrios Unidos',
  'Teusaquillo',
  'Los Mártires',
  'Antonio Nariño',
  'Puente Aranda',
  'La Candelaria',
  'Rafael Uribe Uribe',
  'Ciudad Bolívar',
  'Sumapaz',
] as const

export type Localidad = (typeof LOCALIDADES)[number]

export const PROPERTY_TYPE_LABELS: Record<PropertyType, string> = {
  habitacion: 'Habitación',
  apartaestudio: 'Apartaestudio',
  apartamento: 'Apartamento',
}

export const PROPERTY_STATUS_LABELS: Record<PropertyStatus, string> = {
  draft: 'Borrador',
  in_review: 'En revisión',
  active: 'Activo',
  paused: 'Pausado',
  rented: 'Arrendado',
}

export const ROLE_LABELS: Record<UserRole, string> = {
  student: 'Estudiante',
  landlord: 'Arrendador',
}

/** Los `value` se guardan en properties.amenities (jsonb) */
export const AMENITIES = [
  { value: 'wifi', label: 'Wi-Fi' },
  { value: 'amoblado', label: 'Amoblado' },
  { value: 'bano_privado', label: 'Baño privado' },
  { value: 'cocina_equipada', label: 'Cocina equipada' },
  { value: 'lavadora', label: 'Lavadora' },
  { value: 'escritorio', label: 'Escritorio' },
  { value: 'closet', label: 'Clóset' },
  { value: 'tv', label: 'Televisor' },
  { value: 'balcon', label: 'Balcón' },
  { value: 'parqueadero_bici', label: 'Parqueadero de bicicletas' },
  { value: 'gimnasio', label: 'Gimnasio' },
  { value: 'zona_estudio', label: 'Zona de estudio' },
  { value: 'terraza', label: 'Terraza' },
  { value: 'porteria', label: 'Portería 24 h' },
] as const

/** Los `value` se guardan en properties.services_included (jsonb) */
export const SERVICES = [
  { value: 'agua', label: 'Agua' },
  { value: 'luz', label: 'Luz' },
  { value: 'gas', label: 'Gas' },
  { value: 'internet', label: 'Internet' },
  { value: 'administracion', label: 'Administración' },
  { value: 'aseo_zonas_comunes', label: 'Aseo de zonas comunes' },
  { value: 'otros', label: 'Otros' },
] as const

/** Valor de SERVICES que habilita el campo de texto libre `services_other` */
export const SERVICE_OTHER_VALUE = 'otros'

/** Los `value` se guardan en properties.rules (jsonb) */
export const HOUSE_RULES = [
  { value: 'no_fumar', label: 'No fumar' },
  { value: 'no_mascotas', label: 'No se admiten mascotas' },
  { value: 'mascotas_ok', label: 'Se admiten mascotas' },
  { value: 'no_fiestas', label: 'No se permiten fiestas' },
  { value: 'solo_estudiantes', label: 'Solo estudiantes' },
  { value: 'visitas_restringidas', label: 'Horario de visitas' },
] as const

/** Duraciones de contrato y factor de comisión (espejo de la columna generada) */
export const CONTRACT_DURATIONS = [
  { months: 6, commissionFactor: 0.5, label: '6 meses' },
  { months: 12, commissionFactor: 1, label: '12 meses' },
] as const

export function commissionFor(monthlyRentCop: number, durationMonths: 6 | 12): number {
  return durationMonths === 6 ? Math.round(monthlyRentCop / 2) : monthlyRentCop
}

/** Rutas centralizadas — única fuente para router, guards y navegación */
export const ROUTES = {
  home: '/',
  search: '/buscar',
  property: (id = ':id') => `/inmueble/${id}`,
  login: '/login',
  register: '/registro',
  authCallback: '/auth/callback',
  onboarding: '/onboarding',
  /** Redirección post-login: decide destino según rol/onboarding */
  panel: '/mi-panel',
  student: {
    root: '/estudiante',
    favorites: '/estudiante/favoritos',
    chats: '/estudiante/chats',
    chatThread: (conversationId = ':conversationId') => `/estudiante/chats/${conversationId}`,
    contracts: '/estudiante/contratos',
  },
  landlord: {
    root: '/arrendador',
    properties: '/arrendador/inmuebles',
    newProperty: '/arrendador/inmuebles/nuevo',
    editProperty: (id = ':id') => `/arrendador/inmuebles/${id}/editar`,
    chats: '/arrendador/chats',
    chatThread: (conversationId = ':conversationId') => `/arrendador/chats/${conversationId}`,
    contracts: '/arrendador/contratos',
  },
  admin: {
    review: '/admin/revision',
    marketing: '/admin/marketing',
    marketingPlan: (key = ':planKey') => `/admin/marketing/${key}`,
  },
} as const

export function homeForRole(role: UserRole): string {
  return role === 'landlord' ? ROUTES.landlord.root : ROUTES.student.root
}

export const CHAT_POLICY_MESSAGE =
  'Por tu seguridad y para garantizar el proceso, toda la comunicación se realiza únicamente dentro de la plataforma.'
