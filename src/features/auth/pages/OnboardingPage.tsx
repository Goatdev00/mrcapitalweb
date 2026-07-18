import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { LoadingScreen } from '@/components/shared/LoadingScreen'
import { ROUTES } from '@/config/constants'
import { useUniversities } from '@/hooks/useUniversities'
import { onboardingSchema, type OnboardingInput } from '@/schemas/auth.schema'
import { useAuth } from '../auth-context'
import { completeOnboarding } from '../api'
import { profileQueryKey, useProfile } from '../useProfile'
import { AuthLayout } from '../components/AuthLayout'
import { RoleSelector } from '../components/RoleSelector'

export default function OnboardingPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const profileQuery = useProfile()
  const universitiesQuery = useUniversities()
  const [serverError, setServerError] = useState<string | null>(null)

  const form = useForm<OnboardingInput>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: { fullName: '', universityId: null },
  })

  const profile = profileQuery.data

  // Prellenar el nombre que venga de Google
  useEffect(() => {
    if (profile?.full_name && !form.getValues('fullName')) {
      form.setValue('fullName', profile.full_name)
    }
  }, [profile, form])

  // Si el onboarding ya se completó (p. ej. registro con email/contraseña),
  // esta página no aplica.
  useEffect(() => {
    if (profile?.role) {
      navigate(ROUTES.panel, { replace: true })
    }
  }, [profile, navigate])

  if (profileQuery.isPending) return <LoadingScreen label="Preparando tu cuenta…" />

  const selectedRole = form.watch('role')

  async function onSubmit(values: OnboardingInput) {
    if (!user) return
    setServerError(null)
    try {
      await completeOnboarding(user.id, values)
      await queryClient.invalidateQueries({ queryKey: profileQueryKey(user.id) })
      navigate(ROUTES.panel, { replace: true })
    } catch {
      setServerError('No se pudo guardar tu perfil. Inténtalo de nuevo.')
    }
  }

  const { errors, isSubmitting } = form.formState

  return (
    <AuthLayout
      title="¡Ya casi está!"
      subtitle="Cuéntanos quién eres. Tu perfil define lo que puedes hacer y no podrá cambiarse después."
    >
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5" noValidate>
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
            aria-invalid={Boolean(errors.fullName)}
            {...form.register('fullName')}
          />
          {errors.fullName ? (
            <p className="text-sm text-destructive" role="alert">{errors.fullName.message}</p>
          ) : null}
        </div>

        {selectedRole === 'student' ? (
          <div className="space-y-2">
            <Label htmlFor="universityId">Tu universidad (opcional)</Label>
            <Controller
              control={form.control}
              name="universityId"
              render={({ field }) => (
                <Select
                  value={field.value ?? undefined}
                  onValueChange={field.onChange}
                  disabled={universitiesQuery.isPending}
                >
                  <SelectTrigger id="universityId" className="w-full">
                    <SelectValue
                      placeholder={
                        universitiesQuery.isPending ? 'Cargando universidades…' : 'Selecciona tu universidad'
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {(universitiesQuery.data ?? []).map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <p className="text-xs text-muted-foreground">
              La usaremos para mostrarte primero los inmuebles más cercanos.
            </p>
          </div>
        ) : null}

        {serverError ? (
          <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
            {serverError}
          </p>
        ) : null}

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Empezar
        </Button>
      </form>
    </AuthLayout>
  )
}
