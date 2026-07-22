-- ============================================================================
-- MR CAPITAL — Migrar la clave del plan de marketing a la convención por mes
--
-- El hub de Marketing ahora muestra un recuadro por mes usando la convención de
-- clave marketing_plan_AAAA_MM. El plan de 30 días ya cargado quedó con la clave
-- vieja 'marketing_plan'; esto lo renombra a 'marketing_plan_2026_07' (Julio
-- 2026) SIN tener que volver a pegar el HTML. Ejecutar UNA vez en el SQL Editor.
--
-- Idempotente: si ya no existe la fila vieja, no hace nada.
-- ============================================================================
update public.admin_docs
set key = 'marketing_plan_2026_07'
where key = 'marketing_plan';
