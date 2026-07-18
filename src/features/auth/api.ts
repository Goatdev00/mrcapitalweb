import { supabase } from '@/lib/supabase'
import { ROUTES } from '@/config/constants'
import type { OnboardingInput, RegisterInput } from '@/schemas/auth.schema'

/**
 * Registro con email/contraseña. El rol y el nombre viajan en la metadata:
 * el trigger handle_new_user crea el perfil con ellos, así el usuario de
 * email/contraseña no pasa por onboarding.
 */
export async function signUpWithPassword(input: RegisterInput) {
  const { data, error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      data: {
        role: input.role,
        full_name: input.fullName,
      },
    },
  })
  if (error) throw error
  return data
}

export async function signInWithPassword(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
  return data
}

/**
 * Google OAuth. No hay metadata de rol en este flujo: el perfil se crea con
 * role NULL y el guard RequireOnboarded lleva al usuario a /onboarding.
 */
export async function signInWithGoogle() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}${ROUTES.authCallback}`,
    },
  })
  if (error) throw error
}

export async function signOut() {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}

/** Completa el onboarding: asigna rol (irreversible, ver trigger) y datos mínimos */
export async function completeOnboarding(userId: string, input: OnboardingInput) {
  const { data, error } = await supabase
    .from('profiles')
    .update({
      role: input.role,
      full_name: input.fullName,
      university_id: input.role === 'student' ? (input.universityId ?? null) : null,
    })
    .eq('id', userId)
    .select()
    .single()
  if (error) throw error
  return data
}

/** Traduce los errores más comunes de Supabase Auth a español */
export function authErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  const known: Record<string, string> = {
    'Invalid login credentials': 'Correo o contraseña incorrectos.',
    'Email not confirmed': 'Confirma tu correo antes de ingresar: revisa tu bandeja de entrada.',
    'User already registered': 'Ya existe una cuenta con este correo. Intenta ingresar.',
  }
  for (const [key, value] of Object.entries(known)) {
    if (message.includes(key)) return value
  }
  if (message.includes('rate limit') || message.includes('Too many requests')) {
    return 'Demasiados intentos. Espera un momento y vuelve a intentarlo.'
  }
  return 'Ocurrió un error inesperado. Inténtalo de nuevo.'
}
