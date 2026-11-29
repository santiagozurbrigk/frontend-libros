-- crear_perfil solo lo usa el trigger; no debe poder llamarse por la API.
revoke execute on function public.crear_perfil() from public, anon, authenticated;
-- pg_net solo se usó para la carga inicial.
drop extension if exists pg_net;
