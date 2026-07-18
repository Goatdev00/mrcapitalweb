# MR CAPITAL — Arquitectura (Fase 0)

Marketplace de arriendo de vivienda para estudiantes universitarios en Bogotá.
Frontend estático (React 19 + Vite) en GitHub Pages con dominio propio;
toda la lógica de servidor en Supabase (Postgres + RLS + triggers + Edge Functions).

## Decisiones confirmadas de producto

| Decisión | Valor |
|---|---|
| Marca / repo | MR CAPITAL / `mr-capital` |
| Rol por cuenta | Exclusivo, se fija en onboarding y es inmutable (trigger) |
| Verificación de estudiante | Ninguna en v1 (solo selecciona universidad) |
| Despliegue | GitHub Pages + dominio propio → `base: '/'` + `CNAME` + truco `404.html` |
| Comisión | 6 meses → 0.5 × canon; 12 meses → 1.0 × canon (columna generada) |
| Pagos | Mockeados en v1; estado `pending_payment` y stub de Edge Function listos |

## Decisiones técnicas clave (Fase 0)

1. **Privacidad de ubicación por capas.** La tabla `properties` guarda dirección
   y coordenadas exactas, pero su RLS solo deja leer la fila base al dueño o a
   un estudiante con contrato `accepted`/`pending_payment`/`active` (así se
   "revela" la dirección al aceptar). El público navega por la vista
   `properties_public` (SECURITY DEFINER deliberado) que excluye
   `address_private` y redondea lat/lng a 3 decimales (~110 m).
2. **Filtro anti-fuga transaccionalmente correcto.** Trigger `BEFORE INSERT`
   en `messages`: si `detect_contact_leak()` encuentra patrones, inserta en
   `moderation_log` y hace `RETURN NULL` — el mensaje **no** se inserta pero la
   transacción **no** se aborta, así el log persiste (un `RAISE EXCEPTION`
   revertiría el log). El cliente detecta el bloqueo porque el INSERT devuelve
   0 filas; la capa cliente TS (espejo 1:1 de la función SQL) da el feedback
   inmediato de UX.
3. **Sin extensiones de Postgres.** Haversine propio (SQL puro) para el radio
   universidad↔inmueble y `translate()` para normalizar tildes: menos
   dependencias, mismo resultado a esta escala.
4. **Búsqueda vía RPC** `search_properties(...)`: filtros combinables (precio,
   localidades, tipos, amenities, disponibilidad, radio a universidad). Calcula
   distancia con coordenadas exactas internamente pero devuelve solo las
   aproximadas.
5. **Máquina de estados de contratos en trigger**, con actor validado por
   `auth.uid()`: solo el estudiante acepta/rechaza; solo el arrendador propone,
   avanza y completa; términos inmutables tras crearse (cancelar y re-proponer).
6. **`profiles.role` nullable hasta onboarding** (necesario para Google OAuth,
   donde el registro no trae metadata) y protegido contra cambios después.

## Modelo de datos

```
universities ──< profiles (role: landlord|student, university_id?)
                    │
                    ├──< properties (address_private, lat/lng exactos, status)
                    │       ├──< property_photos  (Storage: property-photos/<property_id>/…)
                    │       ├──< favorites        (student_id, property_id)
                    │       └──< conversations    (unique property_id+student_id)
                    │               ├──< messages   (trigger anti-fuga BEFORE INSERT)
                    │               └──< contracts  (commission_cop generada; máquina de estados)
                    └──< moderation_log (sin acceso cliente; escribe el trigger)

Vistas públicas (security definer, columnas seguras):
  profiles_public   → id, full_name, role, avatar_url
  properties_public → activas, sin address_private, coords ~110 m
RPC: search_properties(filtros…) · haversine_km · detect_contact_leak
```

Migraciones en `supabase/migrations/` (numeradas 100–600): schema → funciones y
triggers → RLS y vistas → storage → realtime → chat helpers. Seed de 19
universidades en `supabase/seed.sql`.

> El árbol de carpetas de abajo es el PLAN de la Fase 0; la estructura final
> difiere en detalles menores (hooks como archivos `hooks.ts` por feature,
> `message.schema.ts` no fue necesario — el chat valida en el detector —,
> el CNAME se genera en el workflow de deploy, no en `public/`, y las fotos
> del wizard van en el paso 5 porque el borrador debe existir antes de subir).
> La fuente de verdad de la estructura real es el árbol del README.

## Arquitectura de carpetas del frontend (Fases 1–5)

```
mr-capital/
├── .github/workflows/deploy.yml     # push a main → install, test, build, Pages
├── index.html
├── vite.config.ts                   # base '/', plugin copia index.html → 404.html
├── tsconfig.json / tsconfig.app.json# strict: true, sin any
├── components.json                  # shadcn/ui
├── public/
│   ├── CNAME                        # dominio propio
│   └── favicon, og-image.png
├── supabase/
│   ├── config.toml
│   ├── migrations/                  # (esta fase — ya escritas)
│   ├── seed.sql
│   └── functions/
│       └── create-payment/index.ts  # stub Wompi/Mercado Pago (Fase 4)
├── src/
│   ├── main.tsx · App.tsx · index.css
│   ├── routes/
│   │   ├── router.tsx               # createBrowserRouter, lazy por ruta
│   │   └── guards.tsx               # RequireAuth · RequireRole · RequireOnboarding
│   ├── lib/
│   │   ├── supabase.ts              # cliente tipado (Database types generados)
│   │   ├── queryClient.ts           # TanStack Query v5
│   │   ├── format.ts                # formatCOP (Intl 'es-CO'), fechas
│   │   └── utils.ts                 # cn()
│   ├── config/constants.ts          # LOCALIDADES, AMENITIES, SERVICIOS, TIPOS, REGLAS
│   ├── types/
│   │   ├── database.types.ts        # supabase gen types typescript
│   │   └── domain.ts
│   ├── schemas/                     # Zod compartido formularios ↔ capa de datos
│   │   ├── auth.schema.ts · property.schema.ts · contract.schema.ts · message.schema.ts
│   ├── stores/ui.store.ts           # Zustand solo UI: wizard step, vista lista/mapa, modales
│   ├── components/
│   │   ├── ui/                      # shadcn
│   │   ├── layout/                  # AppShell, Navbar, MobileNav, Footer
│   │   └── shared/                  # EmptyState, Skeletons, ErrorBoundary, COPInput
│   ├── features/
│   │   ├── auth/                    # Login, Registro, Onboarding (rol), Callback; useAuth, useProfile
│   │   ├── properties/
│   │   │   ├── search/              # SearchPage, filtros, PropertyCard, MapView (lista↔mapa sync)
│   │   │   ├── detail/              # galería, círculo de zona (nunca pin exacto), reglas/servicios
│   │   │   └── wizard/              # 6 pasos; compresión de imágenes en cliente; useProperty*
│   │   ├── favorites/
│   │   ├── chat/
│   │   │   ├── components/          # ConversationList, MessageThread, PolicyBanner, BlockedNotice
│   │   │   ├── hooks/               # useConversations, useMessages (Realtime + RLS)
│   │   │   └── anti-leak/
│   │   │       ├── detector.ts      # espejo TS de detect_contact_leak (capa UX)
│   │   │       └── detector.test.ts # ≥25 positivos + ≥15 negativos (Vitest)
│   │   ├── contracts/               # ProposeContractModal (comisión en vivo), Timeline, useContracts
│   │   └── dashboard/
│   │       ├── student/             # Mis chats · Mis favoritos · Mis contratos
│   │       └── landlord/            # Mis inmuebles · Bandeja por inmueble · Contratos
│   └── pages/                       # Landing, NotFound, Legal (descargo Ley 820 de 2003)
└── README.md
```

## Fases

- **Fase 0** ✅ Arquitectura + SQL completo (migraciones + RLS + seeds)
- **Fase 1** ✅ Scaffolding, Tailwind v4 + shadcn, auth completo con roles, layout
- **Fase 2** ✅ CRUD inmuebles (wizard), Storage de fotos, búsqueda con filtros y mapa
- **Fase 3** ✅ Chat Realtime + filtro anti-fuga (espejo TS↔SQL) + 70 tests
- **Fase 4** ✅ Contratos, comisiones, paneles, timeline, revelado; stub de pagos
- **Fase 5** ✅ Pulido (vendor chunks, skip-link, robots), CI/CD GitHub Pages, README

Cada fase pasó por revisión adversarial multi-agente (hallazgos verificados por
refutación) antes de cerrarse; ver los resúmenes de fase en el historial.
