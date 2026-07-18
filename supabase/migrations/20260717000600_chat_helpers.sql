-- ============================================================================
-- MR CAPITAL — Migración 6: helpers del chat (Fase 3)
--
-- La bandeja de chats necesita la tarjeta del inmueble (título, precio, foto)
-- aunque el inmueble ya no esté 'active' (pausado/arrendado): la vista
-- properties_public no sirve en ese caso y la tabla base es invisible para el
-- estudiante. Esta función SECURITY DEFINER expone SOLO campos seguros y SOLO
-- para conversaciones donde quien llama es participante.
-- ============================================================================

create or replace function public.conversation_property_cards(p_conversation_ids uuid[])
returns table (
  conversation_id uuid,
  property_id uuid,
  title text,
  price_cop integer,
  property_type public.property_type,
  property_status public.property_status,
  cover_path text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id,
    p.id,
    p.title,
    p.price_cop,
    p.property_type,
    p.status,
    (
      select ph.storage_path
      from public.property_photos ph
      where ph.property_id = p.id
      order by ph.position, ph.created_at
      limit 1
    )
  from public.conversations c
  join public.properties p on p.id = c.property_id
  where c.id = any (p_conversation_ids)
    and (select auth.uid()) in (c.student_id, c.landlord_id);
$$;

grant execute on function public.conversation_property_cards to authenticated;
