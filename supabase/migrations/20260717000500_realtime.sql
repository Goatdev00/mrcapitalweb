-- ============================================================================
-- MR CAPITAL — Migración 5: Realtime
--
-- Habilita postgres_changes para chat y contratos. Supabase Realtime respeta
-- RLS con el token del usuario autenticado: cada cliente solo recibe eventos
-- de filas que sus políticas le permiten leer.
-- Los mensajes bloqueados por el filtro anti-fuga nunca generan evento
-- (el trigger devuelve NULL y la fila no se inserta).
-- ============================================================================

alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.conversations;
alter publication supabase_realtime add table public.contracts;
