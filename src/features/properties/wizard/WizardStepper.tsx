import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

interface WizardStepperProps {
  steps: ReadonlyArray<string>
  /** Índice (base 0) del paso actual */
  currentStep: number
  /** Solo se navega hacia atrás: se invoca únicamente con pasos ya completados */
  onStepSelect: (step: number) => void
}

/**
 * Indicador de pasos del wizard. Los pasos completados son botones clicables
 * para volver atrás; el actual se anuncia con aria-current="step".
 */
export function WizardStepper({ steps, currentStep, onStepSelect }: WizardStepperProps) {
  const currentTitle = steps[currentStep] ?? ''

  return (
    <nav aria-label="Pasos de la publicación" className="mt-6">
      <p className="text-sm text-muted-foreground md:hidden">
        Paso {currentStep + 1} de {steps.length}:{' '}
        <span className="font-medium text-foreground">{currentTitle}</span>
      </p>

      <ol className="mt-2 flex items-start md:mt-0">
        {steps.map((title, index) => {
          const isCompleted = index < currentStep
          const isCurrent = index === currentStep
          return (
            <li
              key={title}
              className={cn('flex items-start', index < steps.length - 1 && 'flex-1')}
            >
              <button
                type="button"
                onClick={() => onStepSelect(index)}
                disabled={!isCompleted}
                aria-current={isCurrent ? 'step' : undefined}
                aria-label={`Paso ${index + 1}: ${title}${
                  isCompleted ? ' (completado, volver a este paso)' : isCurrent ? ' (paso actual)' : ' (pendiente)'
                }`}
                className={cn(
                  'flex flex-col items-center gap-1 rounded-lg p-1 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                  isCompleted && 'cursor-pointer',
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'flex size-8 items-center justify-center rounded-full border text-sm font-medium transition-colors',
                    isCurrent && 'border-primary bg-primary text-primary-foreground',
                    isCompleted && 'border-primary bg-primary/10 text-primary',
                    !isCurrent && !isCompleted && 'border-border text-muted-foreground',
                  )}
                >
                  {isCompleted ? <Check className="size-4" /> : index + 1}
                </span>
                <span
                  className={cn(
                    'hidden text-xs md:block',
                    isCurrent ? 'font-medium text-foreground' : 'text-muted-foreground',
                  )}
                >
                  {title}
                </span>
              </button>

              {index < steps.length - 1 ? (
                <span
                  aria-hidden
                  className={cn(
                    'mx-1 mt-5 h-0.5 flex-1 rounded-full sm:mx-2',
                    isCompleted ? 'bg-primary' : 'bg-border',
                  )}
                />
              ) : null}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
