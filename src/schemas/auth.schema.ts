import { z } from 'zod'

const emailField = z
  .string()
  .trim()
  .min(1, 'El correo es obligatorio')
  .email('Escribe un correo válido')

const passwordField = z
  .string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .max(72, 'Máximo 72 caracteres')

const fullNameField = z
  .string()
  .trim()
  .min(3, 'Escribe tu nombre completo')
  .max(80, 'Máximo 80 caracteres')

export const roleField = z.enum(['student', 'landlord'], {
  errorMap: () => ({ message: 'Selecciona un perfil' }),
})

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, 'La contraseña es obligatoria'),
})

export const registerSchema = z
  .object({
    role: roleField,
    fullName: fullNameField,
    email: emailField,
    password: passwordField,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Las contraseñas no coinciden',
  })

export const onboardingSchema = z.object({
  role: roleField,
  fullName: fullNameField,
  /** Solo aplica a estudiantes; opcional (sin verificación en v1) */
  universityId: z.string().uuid().nullable().optional(),
})

export type LoginInput = z.infer<typeof loginSchema>
export type RegisterInput = z.infer<typeof registerSchema>
export type OnboardingInput = z.infer<typeof onboardingSchema>
