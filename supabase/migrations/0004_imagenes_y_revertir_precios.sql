create policy libros_imagenes_admin_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'libros-imagenes' and public.es_admin());
create policy libros_imagenes_admin_editar on storage.objects for update to authenticated
  using (bucket_id = 'libros-imagenes' and public.es_admin());
create policy libros_imagenes_admin_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'libros-imagenes' and public.es_admin());

alter table public.price_changes add column if not exists revertido_at timestamptz;

create or replace function public.revertir_precios(cambio_id bigint) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer; c public.price_changes;
begin
  if not public.es_admin() then raise exception 'Sin permiso'; end if;
  select * into c from public.price_changes where id = cambio_id for update;
  if c.id is null or c.revertido_at is not null then raise exception 'Ese cambio ya fue revertido'; end if;
  update public.products p set precio = (d->>'antes')::numeric, updated_at = now()
  from jsonb_array_elements(c.detalle) d
  where p.id = (d->>'id')::bigint and p.precio = (d->>'despues')::numeric;
  get diagnostics n = row_count;
  update public.price_changes set revertido_at = now() where id = cambio_id;
  return n;
end $$;
grant execute on function public.revertir_precios to authenticated;
revoke execute on function public.revertir_precios from anon, public;
