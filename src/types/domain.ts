import type { Database } from './database.types'

export type UserRole = Database['public']['Enums']['user_role']
export type PropertyType = Database['public']['Enums']['property_type']
export type PropertyStatus = Database['public']['Enums']['property_status']
export type ContractStatus = Database['public']['Enums']['contract_status']

export type Profile = Database['public']['Tables']['profiles']['Row']
export type University = Database['public']['Tables']['universities']['Row']
export type Property = Database['public']['Tables']['properties']['Row']
export type PropertyPhoto = Database['public']['Tables']['property_photos']['Row']
export type Conversation = Database['public']['Tables']['conversations']['Row']
export type Message = Database['public']['Tables']['messages']['Row']
export type Contract = Database['public']['Tables']['contracts']['Row']

export type PublicProfile = Database['public']['Views']['profiles_public']['Row']
export type PublicProperty = Database['public']['Views']['properties_public']['Row']
export type SearchResult = Database['public']['Functions']['search_properties']['Returns'][number]

/** Perfil cuyo onboarding ya se completó (role asignado) */
export type OnboardedProfile = Profile & { role: UserRole }
