-- ============================================================================
-- MR CAPITAL — Migración 4: Storage (fotos de inmuebles)
--
-- Bucket público de lectura (las URLs de fotos de inmuebles activos son
-- públicas por diseño); escritura restringida al dueño del inmueble.
-- Convención de ruta: <property_id>/<uuid>.webp — el primer segmento de la
-- ruta identifica el inmueble y ancla la autorización.
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'property-photos',
  'property-photos',
  true,
  5242880, -- 5 MB por archivo (el cliente comprime a webp antes de subir)
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

create policy "property_photos_storage_read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'property-photos');

create policy "property_photos_storage_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'property-photos'
    and (storage.foldername(name))[1] in (
      select p.id::text from public.properties p
      where p.landlord_id = auth.uid()
    )
  );

create policy "property_photos_storage_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'property-photos'
    and (storage.foldername(name))[1] in (
      select p.id::text from public.properties p
      where p.landlord_id = auth.uid()
    )
  );

create policy "property_photos_storage_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'property-photos'
    and (storage.foldername(name))[1] in (
      select p.id::text from public.properties p
      where p.landlord_id = auth.uid()
    )
  );
