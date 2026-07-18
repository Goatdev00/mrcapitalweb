import { useEffect, useRef, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm, type DefaultValues, type FieldErrors } from 'react-hook-form'
import { Link, useBlocker, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Loader2, SearchX, X } from 'lucide-react'
import { toast } from 'sonner'
import type { z } from 'zod'
import { EmptyState } from '@/components/shared/EmptyState'
import { LoadingScreen } from '@/components/shared/LoadingScreen'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { LOCALIDADES, ROUTES, type Localidad } from '@/config/constants'
import { useMyProperty, usePropertyMutations } from '@/features/properties/hooks'
import {
  WIZARD_STEP_FIELDS,
  propertyWizardSchema,
  type PropertyWizardInput,
} from '@/schemas/property.schema'
import type { Property, PropertyStatus } from '@/types/domain'
import { usePhotoManager } from './usePhotoManager'
import { WizardStepper } from './WizardStepper'
import { StepBasics } from './steps/StepBasics'
import { StepLocation } from './steps/StepLocation'
import { StepPhotos } from './steps/StepPhotos'
import { StepPreview } from './steps/StepPreview'
import { StepPricing } from './steps/StepPricing'
import { StepRules } from './steps/StepRules'

type WizardFormValues = z.input<typeof propertyWizardSchema>

const STEP_TITLES = [
  'Básicos',
  'Ubicación',
  'Precio',
  'Reglas',
  'Fotos',
  'Vista previa',
] as const

const PHOTOS_STEP = 4
const PREVIEW_STEP = 5

/** Fecha local de hoy en formato YYYY-MM-DD */
function todayIso(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

/** Castea con seguridad un jsonb que debería ser un arreglo de strings */
function toStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : []
}

function toLocalidad(value: string): Localidad | undefined {
  return LOCALIDADES.find((item) => item === value)
}

/** Mapea la fila de la BD al formulario del wizard (snake_case → camelCase) */
function rowToForm(row: Property): DefaultValues<WizardFormValues> {
  return {
    title: row.title,
    description: row.description,
    propertyType: row.property_type,
    locality: toLocalidad(row.locality),
    neighborhood: row.neighborhood,
    addressPrivate: row.address_private,
    unitDetails: row.unit_details ?? '',
    contactPhone: row.contact_phone ?? '',
    lat: row.lat,
    lng: row.lng,
    priceCop: row.price_cop,
    depositCop: row.deposit_cop,
    availableFrom: row.available_from,
    servicesIncluded: toStringArray(row.services_included),
    servicesOther: row.services_other ?? '',
    amenities: toStringArray(row.amenities),
    rules: toStringArray(row.rules),
  }
}

/**
 * Wizard de publicación en 6 pasos. Sirve para crear (sin :id) y editar
 * (con :id): al entrar al paso de fotos persiste el borrador para tener
 * un id contra el cual subir imágenes. Si el inmueble ya no es borrador
 * ("edición en vivo"), nada se persiste hasta guardar en la vista previa.
 */
export default function PublishWizardPage() {
  const { id: routeId } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const isEditing = Boolean(routeId)

  const propertyQuery = useMyProperty(routeId)
  const { createDraft, update, setStatus } = usePropertyMutations()

  // Paso inicial desde el state de navegación (reanudar en fotos tras crear el borrador)
  const [step, setStep] = useState(
    () => (location.state as { initialStep?: number } | null)?.initialStep ?? 0,
  )
  const [propertyId, setPropertyId] = useState<string | null>(routeId ?? null)
  const [originalStatus, setOriginalStatus] = useState<PropertyStatus>('draft')
  const [exitDialogOpen, setExitDialogOpen] = useState(false)

  const photoManager = usePhotoManager(propertyId)

  const form = useForm<WizardFormValues, unknown, PropertyWizardInput>({
    resolver: zodResolver(propertyWizardSchema),
    mode: 'onTouched',
    defaultValues: {
      title: '',
      description: '',
      neighborhood: '',
      addressPrivate: '',
      unitDetails: '',
      contactPhone: '',
      lat: Number.NaN,
      lng: Number.NaN,
      priceCop: Number.NaN,
      depositCop: null,
      availableFrom: todayIso(),
      servicesIncluded: [],
      servicesOther: '',
      amenities: [],
      rules: [],
    },
  })

  // Prellenado en edición: una sola vez, para no pisar cambios en refetch
  const prefilled = useRef(false)
  const loadedProperty = propertyQuery.data
  useEffect(() => {
    if (loadedProperty && !prefilled.current) {
      prefilled.current = true
      form.reset(rowToForm(loadedProperty))
      setOriginalStatus(loadedProperty.status)
    }
  }, [loadedProperty, form])

  // Botón "atrás" del navegador: en vez de salir del wizard (perdiendo el avance),
  // retrocede un paso. En el paso 0 sí permite salir. Solo intercepta POP
  // (atrás/adelante del navegador); las navegaciones programáticas son PUSH/REPLACE.
  const blocker = useBlocker(({ historyAction }) => historyAction === 'POP')
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    if (step > 0) {
      setStep((s) => s - 1)
      blocker.reset()
    } else {
      blocker.proceed()
    }
  }, [blocker, step])

  const isSaving = createDraft.isPending || update.isPending || setStatus.isPending
  const wasActive = originalStatus === 'active'
  // Edición "en vivo": el inmueble ya no es borrador; persistir aquí publicaría
  // cambios antes de la vista previa
  const isLiveEdit = isEditing && originalStatus !== 'draft'

  function onInvalid(errors: FieldErrors<WizardFormValues>) {
    const target = WIZARD_STEP_FIELDS.findIndex((stepFields) =>
      stepFields.some((field) => field in errors),
    )
    if (target >= 0) setStep(target)
    toast.error('Revisa los campos marcados en rojo')
  }

  /**
   * Valida el formulario completo y muestra el paso de fotos. En creación y
   * borradores persiste antes de avanzar; en edición en vivo NO persiste ni
   * resetea: los cambios se guardan solo desde la vista previa.
   */
  const persistAndShowPhotos = form.handleSubmit(async (values) => {
    if (isLiveEdit) {
      setStep(PHOTOS_STEP)
      return
    }
    try {
      if (propertyId) {
        await update.mutateAsync({ id: propertyId, input: values })
      } else {
        const created = await createDraft.mutateAsync(values)
        setPropertyId(created.id)
        // Los valores quedan guardados: limpia el estado "sucio" del formulario
        form.reset(form.getValues())
        setStep(PHOTOS_STEP)
        // Cambia a la URL de edición para que un refresh reanude ESTE borrador
        navigate(ROUTES.landlord.editProperty(created.id), {
          replace: true,
          state: { initialStep: PHOTOS_STEP },
        })
        return
      }
      // Los valores quedan guardados: limpia el estado "sucio" del formulario
      form.reset(form.getValues())
      setStep(PHOTOS_STEP)
    } catch {
      toast.error('No se pudo guardar el borrador. Intenta de nuevo.')
    }
  }, onInvalid)

  async function goNext() {
    const stepFields = WIZARD_STEP_FIELDS[step] ?? []
    if (stepFields.length > 0) {
      const isValid = await form.trigger([...stepFields])
      if (!isValid) return
    }
    if (step + 1 === PHOTOS_STEP) {
      await persistAndShowPhotos()
      return
    }
    setStep((value) => Math.min(value + 1, PREVIEW_STEP))
  }

  function goBack() {
    setStep((value) => Math.max(0, value - 1))
  }

  const saveDraftAndExit = form.handleSubmit(async (values) => {
    if (!propertyId) return
    try {
      await update.mutateAsync({ id: propertyId, input: values })
      toast.success('Borrador guardado')
      navigate(ROUTES.landlord.properties)
    } catch {
      toast.error('No se pudieron guardar los cambios. Intenta de nuevo.')
    }
  }, onInvalid)

  const publish = form.handleSubmit(async (values) => {
    if (!propertyId) return
    if (photoManager.photos.length === 0) {
      toast.error('Sube al menos una foto para enviar a revisión')
      setStep(PHOTOS_STEP)
      return
    }
    try {
      await update.mutateAsync({ id: propertyId, input: values })
      if (wasActive) {
        // Edición de un inmueble ya publicado: se mantiene 'active', no vuelve a revisión
        toast.success('Cambios guardados')
      } else {
        await setStatus.mutateAsync({ id: propertyId, status: 'in_review' })
        toast.success(
          '¡Listo! Tu publicación quedó en revisión. Te avisaremos cuando el equipo la apruebe.',
        )
      }
      navigate(ROUTES.landlord.properties)
    } catch {
      toast.error(
        wasActive
          ? 'No se pudieron guardar los cambios. Intenta de nuevo.'
          : 'No se pudo enviar la publicación a revisión. Intenta de nuevo.',
      )
    }
  }, onInvalid)

  function handleExit() {
    if (form.formState.isDirty) {
      setExitDialogOpen(true)
    } else {
      navigate(ROUTES.landlord.properties)
    }
  }

  if (isEditing && propertyQuery.isPending) {
    return <LoadingScreen label="Cargando inmueble…" />
  }

  if (isEditing && (propertyQuery.isError || !propertyQuery.data)) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <EmptyState
          icon={SearchX}
          title="No encontramos este inmueble"
          description="Es posible que haya sido eliminado o que no tengas acceso a él."
          action={
            <Button asChild>
              <Link to={ROUTES.landlord.properties}>Volver a mis inmuebles</Link>
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {isEditing ? 'Editar inmueble' : 'Publicar inmueble'}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {STEP_TITLES.length} pasos sencillos. Tu avance se guarda como borrador a partir del
            paso de fotos.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleExit}
          disabled={photoManager.isUploading}
        >
          <X aria-hidden />
          Salir
        </Button>
      </header>

      <WizardStepper
        steps={STEP_TITLES}
        currentStep={step}
        onStepSelect={(target) => {
          if (target < step) setStep(target)
        }}
      />

      <FormProvider {...form}>
        <form className="mt-8" noValidate onSubmit={(event) => event.preventDefault()}>
          {step === 0 ? <StepBasics /> : null}
          {step === 1 ? <StepLocation /> : null}
          {step === 2 ? <StepPricing /> : null}
          {step === 3 ? <StepRules /> : null}
          {step === PHOTOS_STEP ? (
            <>
              <StepPhotos manager={photoManager} />
              {isLiveEdit ? (
                <p className="mt-4 text-sm text-muted-foreground" role="note">
                  Los cambios de fotos se aplican de inmediato a la publicación.
                </p>
              ) : null}
            </>
          ) : null}
          {step === PREVIEW_STEP ? (
            <StepPreview photos={photoManager.photos} wasActive={wasActive} />
          ) : null}
        </form>
      </FormProvider>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t pt-6">
        <div>
          {step > 0 ? (
            <Button
              type="button"
              variant="ghost"
              onClick={goBack}
              disabled={isSaving || photoManager.isUploading}
            >
              <ArrowLeft aria-hidden />
              Anterior
            </Button>
          ) : null}
        </div>

        {step < PREVIEW_STEP ? (
          <Button
            type="button"
            onClick={() => void goNext()}
            disabled={isSaving || photoManager.isUploading}
          >
            {isSaving ? <Loader2 className="animate-spin" aria-hidden /> : null}
            Siguiente
            <ArrowRight aria-hidden />
          </Button>
        ) : (
          <div className="flex flex-wrap justify-end gap-3">
            {!wasActive ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => void saveDraftAndExit()}
                disabled={isSaving}
              >
                Guardar como borrador
              </Button>
            ) : null}
            <Button type="button" onClick={() => void publish()} disabled={isSaving}>
              {isSaving ? <Loader2 className="animate-spin" aria-hidden /> : null}
              {wasActive ? 'Guardar cambios' : 'Enviar a revisión'}
            </Button>
          </div>
        )}
      </div>

      <AlertDialog open={exitDialogOpen} onOpenChange={setExitDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Salir sin guardar?</AlertDialogTitle>
            <AlertDialogDescription>
              Tienes cambios sin guardar. Si sales ahora, esos cambios se perderán.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Seguir editando</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => navigate(ROUTES.landlord.properties)}
            >
              Salir sin guardar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
