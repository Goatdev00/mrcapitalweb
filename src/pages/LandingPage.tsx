import { Link } from 'react-router-dom'
import { GraduationCap, Handshake, MapPin, MessageSquareLock, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/config/constants'
import coupleKeys from '@/assets/couple-keys.webp'
import coupleHallway from '@/assets/couple-hallway.webp'
import coupleSelfie from '@/assets/couple-selfie.webp'
import coupleBoxes from '@/assets/couple-boxes.webp'

const BENEFITS = [
  {
    icon: MessageSquareLock,
    title: 'Chat seguro dentro de la plataforma',
    description:
      'Toda la comunicación ocurre aquí, con filtros que protegen tus datos personales hasta que exista un contrato.',
  },
  {
    icon: Handshake,
    title: 'Trato directo con el arrendador',
    description:
      'Hablas directamente con el dueño del inmueble dentro de la plataforma, sin agencias ni intermediarios de por medio.',
  },
  {
    icon: MapPin,
    title: 'Cerca de tu universidad',
    description:
      'Filtra por distancia a tu campus: Nacional, Andes, Javeriana y las principales universidades de Bogotá.',
  },
] as const

const STEPS = [
  {
    number: '1',
    title: 'Busca y filtra',
    description: 'Por precio, localidad, tipo de inmueble y cercanía a tu universidad.',
  },
  {
    number: '2',
    title: 'Conversa con seguridad',
    description: 'Resuelve tus dudas por el chat interno y agenda la visita.',
  },
  {
    number: '3',
    title: 'Cierra el acuerdo',
    description: 'Recibe la propuesta de contrato del arrendador y acéptala en un clic.',
  },
] as const

export default function LandingPage() {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-accent/50 via-background to-background">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:py-24 lg:grid-cols-2 lg:items-center">
          <div className="space-y-6">
            <p className="inline-flex items-center gap-2 rounded-full border border-gold/40 bg-card px-3 py-1 text-xs font-medium text-gold-deep">
              <GraduationCap className="size-3.5" aria-hidden />
              Vivienda estudiantil de confianza en Bogotá
            </p>
            <h1 className="font-display text-4xl font-semibold text-balance sm:text-5xl lg:text-6xl">
              Encuentra tu <span className="text-gold-gradient italic">mejor opción</span> de
              vivienda universitaria
            </h1>
            <p className="max-w-prose text-lg text-muted-foreground">
              Habitaciones, apartaestudios y apartamentos cerca de tu universidad. Comunicación
              protegida, condiciones claras y trato directo con el arrendador.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg">
                <Link to={ROUTES.search}>
                  <Search aria-hidden />
                  Buscar vivienda
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-gold/50 text-gold-deep hover:bg-accent hover:text-gold-deep"
              >
                <Link to={ROUTES.register}>Soy arrendador: publicar</Link>
              </Button>
            </div>
          </div>

          <div className="hidden justify-center lg:flex">
            <div className="relative">
              <div className="overflow-hidden rounded-[2rem] shadow-2xl ring-1 ring-gold/30">
                <img
                  src={coupleKeys}
                  alt="Pareja de estudiantes con las llaves de su nuevo hogar"
                  width={1500}
                  height={1000}
                  className="aspect-[5/4] w-[26rem] object-cover"
                />
              </div>
              <div
                aria-hidden
                className="absolute -bottom-5 -left-8 rounded-xl border border-gold/30 bg-card px-4 py-3 shadow-xl"
              >
                <p className="text-xs text-muted-foreground">Trato directo</p>
                <p className="font-semibold text-gold-deep">Sin intermediarios</p>
              </div>
              <div
                aria-hidden
                className="absolute -top-5 -right-8 rounded-xl border border-gold/30 bg-card px-4 py-3 shadow-xl"
              >
                <p className="text-xs text-muted-foreground">Chat interno</p>
                <p className="font-semibold text-primary">Datos protegidos</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Beneficios */}
      <section className="mx-auto max-w-6xl px-4 py-16" aria-labelledby="beneficios">
        <div className="mx-auto mb-10 flex max-w-2xl flex-col items-center gap-4 text-center">
          <div className="rule-gold w-24" />
          <h2 id="beneficios" className="font-display text-3xl font-semibold sm:text-4xl">
            Una plataforma pensada para protegerte
          </h2>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {BENEFITS.map((benefit) => (
            <article
              key={benefit.title}
              className="group rounded-2xl border bg-card p-6 transition-shadow hover:border-gold/40 hover:shadow-xl"
            >
              <span className="flex size-12 items-center justify-center rounded-xl bg-accent text-gold-deep ring-1 ring-gold/20">
                <benefit.icon className="size-5" aria-hidden />
              </span>
              <h3 className="mt-4 font-semibold">{benefit.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{benefit.description}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Cómo funciona */}
      <section className="bg-muted/40 py-16" aria-labelledby="como-funciona">
        <div className="mx-auto max-w-6xl px-4">
          <h2 id="como-funciona" className="text-center font-display text-3xl font-semibold sm:text-4xl">
            Así de simple
          </h2>
          <ol className="mt-10 grid gap-6 md:grid-cols-3">
            {STEPS.map((step) => (
              <li key={step.number} className="rounded-2xl border bg-card p-6">
                <span className="flex size-10 items-center justify-center rounded-full bg-primary font-display text-lg font-semibold text-gold ring-1 ring-gold/30">
                  {step.number}
                </span>
                <h3 className="mt-4 font-semibold">{step.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{step.description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Lifestyle */}
      <section className="mx-auto max-w-6xl px-4 py-16" aria-labelledby="lifestyle">
        <div className="mx-auto mb-10 flex max-w-2xl flex-col items-center gap-4 text-center">
          <div className="rule-gold w-24" />
          <h2 id="lifestyle" className="font-display text-3xl font-semibold sm:text-4xl">
            Tu próximo hogar te espera
          </h2>
          <p className="text-muted-foreground">
            Miles de estudiantes ya encontraron su lugar cerca del campus. La próxima llave
            podría ser la tuya.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { src: coupleHallway, alt: 'Pareja de estudiantes llevando cajas a su nuevo apartamento' },
            { src: coupleSelfie, alt: 'Estudiantes tomándose una foto mientras se mudan' },
            { src: coupleBoxes, alt: 'Pareja joven con cajas de mudanza, felices con su nuevo hogar' },
          ].map((photo, index) => (
            <div
              key={photo.src}
              className={`group overflow-hidden rounded-2xl ring-1 ring-gold/20 ${
                index === 0 ? 'sm:col-span-2 lg:col-span-1' : ''
              }`}
            >
              <img
                src={photo.src}
                alt={photo.alt}
                loading="lazy"
                className="aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
            </div>
          ))}
        </div>
      </section>

      {/* CTA arrendadores */}
      <section className="mx-auto max-w-6xl px-4 pb-16">
        <div className="relative flex flex-col items-start gap-6 overflow-hidden rounded-3xl bg-primary px-8 py-12 text-primary-foreground shadow-2xl ring-1 ring-gold/25 sm:flex-row sm:items-center sm:justify-between">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-16 -right-10 size-56 rounded-full bg-gold/15 blur-3xl"
          />
          <div className="relative">
            <h2 className="font-display text-2xl font-semibold sm:text-3xl">
              ¿Tienes un inmueble cerca de una universidad?
            </h2>
            <p className="mt-3 max-w-prose text-primary-foreground/85">
              Publícalo gratis y llega directo a miles de estudiantes que buscan vivienda en tu zona.
              Tú defines las condiciones y hablas directo con cada interesado.
            </p>
          </div>
          <Button
            asChild
            size="lg"
            className="relative shrink-0 bg-gold text-gold-foreground shadow-lg hover:bg-gold/90"
          >
            <Link to={ROUTES.register}>Publicar mi inmueble</Link>
          </Button>
        </div>
      </section>
    </>
  )
}
