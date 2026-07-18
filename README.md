# MR CAPITAL

Marketplace de arriendo de vivienda para estudiantes universitarios en Bogotá.
Conecta **arrendadores** (publican habitaciones, apartaestudios y apartamentos)
con **estudiantes** (buscan, guardan favoritos, chatean y cierran contrato) —
con toda la comunicación **dentro de la plataforma**, protegida por un filtro
anti-desintermediación de dos capas, y **comisiones 100 % transparentes**:
contrato de 6 meses → 0.5 × canon · 12 meses → 1 × canon.

**Stack**: React 19 + TypeScript estricto + Vite · Tailwind CSS v4 + shadcn/ui ·
TanStack Query v5 · Zustand · React Hook Form + Zod · React Router v7 ·
Supabase (Postgres + RLS, Auth, Realtime, Storage, Edge Functions) ·
MapLibre GL + OpenStreetMap · GitHub Pages + Actions.

> Frontend 100 % estático: **toda** la lógica de servidor vive en Supabase
> (políticas RLS, triggers PL/pgSQL y funciones SECURITY DEFINER). La anon key
> es pública por diseño; la seguridad real es Row Level Security en cada tabla.

---

## Puesta en marcha

### 1. Proyecto Supabase (~5 min)

1. Crea un proyecto en [supabase.com](https://supabase.com).
2. **SQL Editor** → pega y ejecuta [`supabase/setup-completo.sql`](supabase/setup-completo.sql)
   (esquema + triggers + RLS + realtime + seed de 19 universidades).
3. Ejecuta [`supabase/setup-storage.sql`](supabase/setup-storage.sql). Si da
   `must be owner of table objects`, crea las políticas desde la UI
   (**Storage → property-photos → Policies**) siguiendo [SETUP-SUPABASE.md](SETUP-SUPABASE.md).
4. **Authentication → Sign In / Up → Email**: desactiva *Confirm email* en
   desarrollo (o configura SMTP). Google OAuth (opcional): Providers → Google
   con credenciales de Google Cloud Console y `http://localhost:5173` en las
   Redirect URLs.

> Alternativa con CLI: `supabase link --project-ref <ref>` + `supabase db push`
> (aplica `supabase/migrations/` en orden) y el seed con `supabase db reset --linked`.

### 2. Variables de entorno

```bash
cp .env.example .env.local
```

Completa con **Settings → API Keys**: la URL del proyecto y la key
**publishable** (`sb_publishable_...`) o la *anon* legacy (`eyJ...`).
⚠ **Nunca** la secreta (`sb_secret_...`): saltaría el RLS.

### 3. Desarrollo

```bash
npm install
npm run verify:supabase   # comprueba esquema, seed, RPCs y bucket (todo ✔)
npm run dev               # http://localhost:5173
```

| Script | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Typecheck estricto + build de producción (genera `dist/404.html` para SPA) |
| `npm test` | Batería del filtro anti-fuga: 76 tests del espejo TS + paridad con el SQL vía RPC (se salta sin credenciales) |
| `npm run lint` | ESLint (cero `any`) |
| `npm run verify:supabase` | Diagnóstico del aprovisionamiento remoto |

Requisito: Node 20.19+ (recomendado **22 LTS**).

---

## Despliegue (GitHub Pages)

1. Sube el repo a GitHub y en **Settings → Pages** elige *Source: GitHub Actions*.
2. **Settings → Secrets and variables → Actions → Variables**: crea
   `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (la publishable).
3. Push a `main` → [.github/workflows/deploy.yml](.github/workflows/deploy.yml)
   instala, corre los tests, construye y publica `dist/`.
4. **Dominio propio**: descomenta el paso `CNAME` del workflow con tu dominio,
   apunta el DNS (`CNAME www → <usuario>.github.io`) y añade el dominio en
   Settings → Pages. Añade también la URL final en Supabase → Authentication →
   URL Configuration (Site URL y Redirect URLs).

Los deep links funcionan porque el build copia `index.html` → `404.html`
(GitHub Pages sirve esa copia y React Router resuelve la ruta).

---

## Arquitectura

```
src/
├── config/constants.ts      # localidades, amenities, rutas, comisión
├── schemas/                 # Zod compartido formularios ↔ datos (espejo de los CHECK SQL)
├── lib/                     # supabase tipado, formato COP es-CO, geo, storage
├── components/              # ui (shadcn) · layout · shared · map (MapLibre)
└── features/
    ├── auth/                # login, registro, Google OAuth, onboarding con rol
    ├── properties/          # búsqueda+mapa, wizard 6 pasos, detalle
    ├── dashboard/           # home y panel de inmuebles por rol
    ├── favorites/
    ├── chat/                # Realtime + anti-leak/ (detector espejo + 76 tests)
    └── contracts/           # propuestas, comisión, timeline, dirección revelada
supabase/
├── migrations/              # 6 migraciones: schema, funciones, RLS, storage, realtime, chat
├── setup-completo.sql       # consolidado para el SQL Editor
├── seed.sql                 # universidades de Bogotá
└── functions/create-payment # stub de pagos (v1 mockeado)
```

Detalle de decisiones en [ARCHITECTURE.md](ARCHITECTURE.md).

### Seguridad y privacidad (lo importante)

- **RLS en las 9 tablas**; el público navega por vistas SECURITY DEFINER que
  exponen solo columnas seguras y coordenadas difuminadas (~110 m).
- **La dirección exacta jamás se publica**: la fila base de `properties` solo
  es legible por el dueño o por un estudiante con contrato
  `accepted`/`pending_payment`/`active` — así se implementa el "revelado".
- **Filtro anti-fuga de dos capas**: detector TS en el cliente (feedback
  inmediato) espejo 1:1 del trigger `BEFORE INSERT` en Postgres (defensa real).
  Detecta teléfonos en todos los formatos y evasiones (dígitos en palabras,
  o-como-cero, guiones tipográficos, caracteres invisibles, fullwidth, inglés),
  correos ofuscados, dominios, redes y frases de contacto. El mensaje bloqueado
  **no se inserta** y queda en `moderation_log` (sin acceso desde el cliente).
  La batería compartida (`test-cases.ts`) corre contra ambas implementaciones.
- La comisión es una **columna generada** en la BD: nadie puede mostrarla
  distinta de lo que se cobrará.

---

## Activar pagos (v2)

La arquitectura queda lista; en v1 el arrendador activa el contrato manualmente.

1. Elige pasarela (Wompi o Mercado Pago) y configura sus secrets:
   `supabase secrets set WOMPI_PRIVATE_KEY=...` (o `MP_ACCESS_TOKEN`).
2. Implementa [`supabase/functions/create-payment`](supabase/functions/create-payment/index.ts)
   siguiendo el plan documentado en el propio archivo: validar contrato
   `accepted` → crear orden por `commission_cop` → transicionar a
   `pending_payment` → devolver URL de pago.
3. Crea `payment-webhook` que verifique la firma del webhook y transicione
   `pending_payment → active` con service role.
4. En la UI, cambia el botón "Activar contrato" del arrendador por "Solicitar
   pago" que llame a la función. La máquina de estados del trigger **ya acepta**
   `accepted → pending_payment → active`; no hay migración pendiente.

---

## Aviso legal

MR CAPITAL facilita el encuentro y el acuerdo entre las partes. La
formalización legal del contrato de arrendamiento (Ley 820 de 2003) es
responsabilidad del arrendador y del arrendatario.

## Troubleshooting

| Problema | Causa/solución |
|---|---|
| `Faltan VITE_SUPABASE_URL...` al arrancar | Copia `.env.example` → `.env.local` con tus valores |
| `verify:supabase` marca ✘ en tablas/RPC | Falta ejecutar `setup-completo.sql` en el SQL Editor |
| Subir fotos falla con 403 | Faltan las políticas de Storage (`setup-storage.sql` o UI) |
| El registro no entra directo | *Confirm email* activo sin SMTP: desactívalo en desarrollo |
| Google OAuth redirige mal | Falta la URL en Authentication → URL Configuration |
| npm avisa `EBADENGINE` | Node < 20.19 (p. ej. 21.x EOL): instala Node 22 LTS |
