import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from 'react-router-dom'
import { Loader2, MailCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { ROUTES } from '@/config/constants'
import { registerSchema, type RegisterInput } from '@/schemas/auth.schema'
import { authErrorMessage, signUpWithPassword } from '../api'
import { AuthLayout } from '../components/AuthLayout'
import { GoogleButton } from '../components/GoogleButton'
import { RoleSelector } from '../components/RoleSelector'

export default function RegisterPage() {
  const navigate = useNavigate()
  const [serverError, setServerError] = useState<string | null>(null)
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false)

  const form = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', password: '', confirmPassword: '' },
  })

  async function onSubmit(values: RegisterInput) {
    setServerError(null)
    try {
      const { session } = await signUpWithPassword(values)
      if (session) {
        // Confirmación de correo desactivada en el proyecto → sesión inmediata
        navigate(ROUTES.panel, { replace: true })
      } else {
        setAwaitingConfirmation(true)
      }
    } catch (error) {
      setServerError(authErrorMessage(error))
    }
  }

  if (awaitingConfirmation) {
    return (
      <AuthLayout title="Revisa tu correo">
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-accent text-primary">
            <MailCheck className="size-7" aria-hidden />
          </span>
          <p className="text-sm text-muted-foreground">
            Te enviamos un enlace de confirmación. Ábrelo para activar tu cuenta y luego ingresa.
          </p>
          <Button asChild variant="outline" className="w-full">
            <Link to={ROUTES.login}>Ir a ingresar</Link>
          </Button>
        </div>
      </AuthLayout>
    )
  }

  const { errors, isSubmitting } = form.formState

  return (
    <AuthLayout
      title="Crea tu cuenta"
      subtitle="Elige tu perfil: define lo que puedes hacer en la plataforma y no podrá cambiarse después."
    >
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Controller
          control={form.control}
          name="role"
          render={({ field, fieldState }) => (
            <RoleSelector value={field.value} onChange={field.onChange} error={fieldState.error?.message} />
          )}
        />

        <div className="space-y-2">
          <Label htmlFor="fullName">Nombre completo</Label>
          <Input
            id="fullName"
            autoComplete="name"
            placeholder="Como aparecerá en tu perfil"
            aria-invalid={Boolean(errors.fullName)}
            {...form.register('fullName')}
          />
          {errors.fullName ? (
            <p className="text-sm text-destructive" role="alert">{errors.fullName.message}</p>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="email">Correo electrónico</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            aria-invalid={Boolean(errors.email)}
            {...form.register('email')}
          />
          {errors.email ? (
            <p className="text-sm text-destructive" role="alert">{errors.email.message}</p>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="password">Contraseña</Label>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.password)}
              {...form.register('password')}
            />
            {errors.password ? (
              <p className="text-sm text-destructive" role="alert">{errors.password.message}</p>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirmPassword">Confirmar contraseña</Label>
            <Input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.confirmPassword)}
              {...form.register('confirmPassword')}
            />
            {errors.confirmPassword ? (
              <p className="text-sm text-destructive" role="alert">{errors.confirmPassword.message}</p>
            ) : null}
          </div>
        </div>

        {serverError ? (
          <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
            {serverError}
          </p>
        ) : null}

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Crear cuenta
        </Button>
      </form>

      <div className="my-4 flex items-center gap-3">
        <Separator className="flex-1" />
        <span className="text-xs text-muted-foreground">o</span>
        <Separator className="flex-1" />
      </div>

      <GoogleButton label="Registrarme con Google" />
      <p className="mt-2 text-center text-xs text-muted-foreground">
        Si usas Google, elegirás tu perfil en el siguiente paso.
      </p>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        ¿Ya tienes cuenta?{' '}
        <Link to={ROUTES.login} className="font-medium text-primary hover:underline">
          Ingresa
        </Link>
      </p>
    </AuthLayout>
  )
}
