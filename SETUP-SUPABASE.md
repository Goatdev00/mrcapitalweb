# Puesta en marcha de Supabase — MR CAPITAL

Con tu proyecto Supabase creado, faltan **3 pasos** (~5 minutos) para dejar el
esquema aplicado y la app conectada.

## 1. Aplicar el esquema y el seed (obligatorio)

1. Abre el Dashboard → **SQL Editor** → *New query*.
2. Copia TODO el contenido de [`supabase/setup-completo.sql`](supabase/setup-completo.sql)
   (esquema + funciones + RLS + realtime + universidades) y pégalo.
3. Clic en **Run**. Debe terminar sin errores ("Success").

## 2. Políticas de Storage (obligatorio para subir fotos)

1. En el SQL Editor, ejecuta el contenido de [`supabase/setup-storage.sql`](supabase/setup-storage.sql).
2. **Si te da el error "must be owner of table objects"** (pasa en proyectos
   nuevos), crea las políticas desde la UI: **Storage → property-photos →
   Policies** y añade:
   - *SELECT* para `anon, authenticated`: `bucket_id = 'property-photos'`
   - *INSERT / UPDATE / DELETE* para `authenticated`:
     ```sql
     bucket_id = 'property-photos'
     and (storage.foldername(name))[1] in (
       select p.id::text from public.properties p where p.landlord_id = auth.uid()
     )
     ```
   (El bucket ya existe; si no existiera, créalo público con límite de 5 MB.)

## 3. Claves del frontend (obligatorio)

1. Dashboard → **Settings → API Keys**: copia la key **publishable**
   (`sb_publishable_...`) — o la *anon* legacy (`eyJ...`), cualquiera de las dos.
2. Pégala en `.env.local` reemplazando `PEGA_AQUI_TU_KEY_PUBLISHABLE`.
3. ⚠ **Rota la key secreta**: la `sb_secret_...` estuvo pegada en un archivo
   versionable (`.env.example`). En Settings → API Keys → *Rotate* la invalidas
   en segundos. La key secreta jamás debe salir de un entorno de servidor.

## 4. Verificar (recomendado)

```bash
npm run verify:supabase
```

Debe mostrar ✔ en: universities (19), properties_public, search_properties,
detect_contact_leak (positivo y negativo) y el bucket. Si todo está en verde,
`npm run dev` ya funciona contra tu base real.

## Extra recomendado para probar auth sin fricción

- **Authentication → Sign In / Up → Email**: desactiva "Confirm email" mientras
  desarrollas (o configura SMTP). Así el registro entra directo sin correo.
- **Google OAuth** (opcional): Authentication → Providers → Google con
  credenciales de Google Cloud Console; añade `http://localhost:5173` a las
  *Redirect URLs* (Authentication → URL Configuration).
