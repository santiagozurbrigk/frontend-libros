-- Consultas del panel (empleado/admin). Corren con los permisos de quien llama (RLS aplica).
create or replace function public.dia_ar(t timestamptz) returns date
language sql immutable parallel safe set search_path = '' as
$$ select (t at time zone 'America/Argentina/Buenos_Aires')::date $$;

create index if not exists orders_dia_idx on public.orders (public.dia_ar(created_at));
create index if not exists orders_dia_entrega_idx on public.orders (public.dia_ar(entregado_at)) where entregado_at is not null;

-- Pedido completo en JSON (cliente + items)
create or replace function public.pedido_json(o public.orders) returns jsonb
language sql stable set search_path = '' as $$
  select to_jsonb(o) || jsonb_build_object(
    'cliente', (select jsonb_build_object('nombre', p.nombre, 'email', p.email, 'telefono', p.telefono, 'colegio', p.colegio)
                from public.profiles p where p.id = o.user_id),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'product_id', i.product_id, 'nombre', i.nombre,
                                 'precio_unitario', i.precio_unitario, 'cantidad', i.cantidad) order by i.nombre)
                       from public.order_items i where i.order_id = o.id), '[]'::jsonb),
    'entregado_por_nombre', (select p.nombre from public.profiles p where p.id = o.entregado_por))
$$;

-- Búsqueda de pedidos: número exacto, o nombre / email / teléfono del cliente (sin acentos, parcial).
create or replace function public.buscar_pedidos(
  q text default '', est public.estado_pedido default null,
  desde date default null, hasta date default null, lim int default 50, off int default 0)
returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  t text := public.normalizar(trim(coalesce(q, '')));
  digitos text := regexp_replace(coalesce(q, ''), '\D', '', 'g');
  res jsonb;
begin
  if not public.es_staff() then raise exception 'Sin permiso'; end if;
  with base as (
    select o.* from public.orders o
    join public.profiles p on p.id = o.user_id
    where (est is null or o.estado = est)
      and (desde is null or public.dia_ar(o.created_at) >= desde)
      and (hasta is null or public.dia_ar(o.created_at) <= hasta)
      and (t = ''
           or (digitos <> '' and digitos = trim(q) and length(digitos) <= 6 and o.numero = digitos::int)
           or public.normalizar(p.nombre || ' ' || p.email) like '%' || t || '%'
           or (length(digitos) >= 4 and regexp_replace(p.telefono, '\D', '', 'g') like '%' || digitos || '%'))
  )
  select jsonb_build_object(
    'total', (select count(*) from base),
    'pedidos', coalesce((select jsonb_agg(public.pedido_json(b) order by b.created_at desc)
                         from (select * from base order by created_at desc limit lim offset off) b), '[]'::jsonb))
  into res;
  return res;
end $$;

-- Escaneo: pedido por número exacto
create or replace function public.pedido_por_numero(n int) returns jsonb
language plpgsql stable set search_path = '' as $$
begin
  if not public.es_staff() then raise exception 'Sin permiso'; end if;
  return (select public.pedido_json(o) from public.orders o where o.numero = n);
end $$;

-- Reporte de entregas de un día (hora argentina)
create or replace function public.reporte_entregas(dia date) returns jsonb
language plpgsql stable set search_path = '' as $$
begin
  if not public.es_staff() then raise exception 'Sin permiso'; end if;
  return (
    select jsonb_build_object(
      'cantidad', count(*),
      'importe', coalesce(sum(o.total), 0),
      'pedidos', coalesce(jsonb_agg(public.pedido_json(o) order by o.entregado_at), '[]'::jsonb))
    from public.orders o
    where o.estado = 'entregado' and o.entregado_at is not null and public.dia_ar(o.entregado_at) = dia);
end $$;

-- Hoja de ruta: libros a imprimir con cantidades y en qué pedidos va cada uno
create or replace function public.hoja_de_ruta(desde date, hasta date, estados public.estado_pedido[] default array['pendiente','en_proceso']::public.estado_pedido[])
returns jsonb
language plpgsql stable set search_path = '' as $$
begin
  if not public.es_staff() then raise exception 'Sin permiso'; end if;
  return (
    with items as (
      select i.product_id, i.nombre, i.cantidad, o.numero, p.paginas, p.categoria
      from public.orders o
      join public.order_items i on i.order_id = o.id
      left join public.products p on p.id = i.product_id
      where o.estado = any (estados)
        and public.dia_ar(o.created_at) between desde and hasta)
    select jsonb_build_object(
      'pedidos', (select count(distinct numero) from items),
      'copias', coalesce((select sum(cantidad) from items), 0),
      'libros', coalesce((
        select jsonb_agg(x order by x->>'categoria', x->>'nombre') from (
          select jsonb_build_object(
            'product_id', product_id, 'nombre', min(nombre), 'paginas', max(paginas), 'categoria', max(categoria),
            'copias', sum(cantidad),
            'pedidos', jsonb_agg(jsonb_build_object('numero', numero, 'cantidad', cantidad) order by numero)) as x
          from items group by product_id, case when product_id is null then nombre end) s), '[]'::jsonb))
  );
end $$;

-- Estadísticas para el admin
create or replace function public.estadisticas(desde date, hasta date) returns jsonb
language plpgsql stable set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'Sin permiso'; end if;
  return (
    with o as (
      select * from public.orders
      where estado <> 'cancelado' and public.dia_ar(created_at) between desde and hasta),
    it as (select i.*, p.categoria from public.order_items i join o on o.id = i.order_id left join public.products p on p.id = i.product_id)
    select jsonb_build_object(
      'pedidos', (select count(*) from o),
      'ventas', (select coalesce(sum(total), 0) from o),
      'ticket_promedio', (select coalesce(round(avg(total)), 0) from o),
      'libros_vendidos', (select coalesce(sum(cantidad), 0) from it),
      'clientes', (select count(distinct user_id) from o),
      'clientes_nuevos', (select count(*) from public.profiles p where public.dia_ar(p.created_at) between desde and hasta),
      'cancelados', (select count(*) from public.orders x where x.estado = 'cancelado' and public.dia_ar(x.created_at) between desde and hasta),
      'por_estado', (select jsonb_object_agg(estado, n) from (select estado, count(*) n from o group by estado) s),
      'por_dia', coalesce((select jsonb_agg(jsonb_build_object('dia', d, 'pedidos', n, 'ventas', v) order by d)
                  from (select public.dia_ar(created_at) d, count(*) n, sum(total) v from o group by 1) s), '[]'::jsonb),
      'por_categoria', coalesce((select jsonb_agg(jsonb_build_object('categoria', coalesce(categoria, 'otros'), 'copias', n, 'ventas', v))
                  from (select categoria, sum(cantidad) n, sum(cantidad * precio_unitario) v from it group by 1) s), '[]'::jsonb),
      'top_libros', coalesce((select jsonb_agg(jsonb_build_object('nombre', nombre, 'copias', n) order by n desc)
                  from (select nombre, sum(cantidad) n from it group by nombre order by 2 desc limit 15) s), '[]'::jsonb),
      'top_colegios', coalesce((select jsonb_agg(jsonb_build_object('colegio', c, 'pedidos', n) order by n desc)
                  from (select initcap(trim(p.colegio)) c, count(*) n from o join public.profiles p on p.id = o.user_id
                        where trim(p.colegio) <> '' group by 1 order by 2 desc limit 10) s), '[]'::jsonb),
      'por_hora', coalesce((select jsonb_agg(jsonb_build_object('hora', h, 'pedidos', n) order by h)
                  from (select extract(hour from created_at at time zone 'America/Argentina/Buenos_Aires')::int h, count(*) n from o group by 1) s), '[]'::jsonb),
      'horas_hasta_listo', (select round(avg(extract(epoch from listo_at - created_at) / 3600)::numeric, 1) from o where listo_at is not null),
      'horas_hasta_entrega', (select round(avg(extract(epoch from entregado_at - created_at) / 3600)::numeric, 1) from o where entregado_at is not null)
    ));
end $$;

grant execute on function public.buscar_pedidos, public.pedido_por_numero, public.reporte_entregas,
  public.hoja_de_ruta, public.estadisticas to authenticated;
revoke execute on function public.buscar_pedidos, public.pedido_por_numero, public.reporte_entregas,
  public.hoja_de_ruta, public.estadisticas from anon, public;
