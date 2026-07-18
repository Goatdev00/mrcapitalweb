import { GraduationCap, KeyRound } from 'lucide-react'
import type { UserRole } from '@/types/domain'
import { cn } from '@/lib/utils'

const OPTIONS: Array<{
  value: UserRole
  title: string
  description: string
  icon: typeof GraduationCap
}> = [
  {
    value: 'student',
    title: 'Soy estudiante',
    description: 'Busco habitación, apartaestudio o apartamento cerca de mi universidad',
    icon: GraduationCap,
  },
  {
    value: 'landlord',
    title: 'Soy arrendador',
    description: 'Quiero publicar y administrar mis inmuebles para estudiantes',
    icon: KeyRound,
  },
]

interface RoleSelectorProps {
  value: UserRole | undefined
  onChange: (role: UserRole) => void
  error?: string
}

/** Selección de perfil como radiogroup accesible con tarjetas grandes */
export function RoleSelector({ value, onChange, error }: RoleSelectorProps) {
  return (
    <div role="radiogroup" aria-label="Tipo de perfil" className="grid gap-3 sm:grid-cols-2">
      {OPTIONS.map((option) => {
        const selected = value === option.value
        const Icon = option.icon
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex flex-col items-start gap-2 rounded-xl border-2 p-4 text-left transition-colors',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              selected
                ? 'border-primary bg-accent'
                : 'border-border bg-card hover:border-muted-foreground/40',
            )}
          >
            <span
              className={cn(
                'flex size-10 items-center justify-center rounded-lg',
                selected ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
              )}
            >
              <Icon className="size-5" aria-hidden />
            </span>
            <span className="font-semibold">{option.title}</span>
            <span className="text-sm text-muted-foreground">{option.description}</span>
          </button>
        )
      })}
      {error ? (
        <p className="text-sm text-destructive sm:col-span-2" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
