-- Colegios con siglas (IAE, ICT) se muestran en mayúsculas en las estadísticas.
create or replace function public.nombre_colegio(t text) returns text
language sql immutable set search_path = '' as
$$ select case when length(trim(t)) <= 4 then upper(trim(t)) else initcap(trim(t)) end $$;
-- (estadisticas() se actualizó para usar nombre_colegio; ver 0003 + este cambio aplicado en Supabase)
