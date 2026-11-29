-- Esquema del sistema de Libros (Supabase / Postgres)
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- unaccent inmutable para poder indexar búsquedas sin acentos
create or replace function public.normalizar(t text) returns text
language sql immutable parallel safe set search_path = '' as
$$ select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(t, ''))) $$;

-- ---------- Perfiles ----------
create type public.rol as enum ('cliente', 'empleado', 'admin');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nombre text not null default '',
  email text not null default '',
  telefono text not null default '',
  colegio text not null default '',
  rol public.rol not null default 'cliente',
  legacy_id text unique,
  created_at timestamptz not null default now()
);
create index profiles_busqueda_idx on public.profiles
  using gin ((public.normalizar(nombre || ' ' || email || ' ' || telefono)) extensions.gin_trgm_ops);

create or replace function public.mi_rol() returns public.rol
language sql stable security definer set search_path = '' as
$$ select rol from public.profiles where id = auth.uid() $$;

create or replace function public.es_staff() returns boolean
language sql stable security definer set search_path = '' as
$$ select coalesce(public.mi_rol() in ('empleado', 'admin'), false) $$;

create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select coalesce(public.mi_rol() = 'admin', false) $$;

-- Crea el perfil al registrarse. El rol NUNCA se toma de los metadatos del usuario.
create or replace function public.crear_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, nombre, email, telefono, colegio, legacy_id, created_at)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nombre', ''),
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'telefono', ''),
    coalesce(new.raw_user_meta_data ->> 'colegio', ''),
    new.raw_app_meta_data ->> 'legacy_id',
    coalesce(new.created_at, now())
  ) on conflict (id) do nothing;
  return new;
end $$;
create trigger al_crear_usuario after insert on auth.users
  for each row execute function public.crear_perfil();

-- ---------- Catálogo ----------
create table public.products (
  id bigint generated always as identity primary key,
  nombre text not null,
  descripcion text not null default '',
  precio numeric(12, 2) not null check (precio >= 0),
  paginas integer not null default 0,
  categoria text not null check (categoria in ('escolares', 'ingles')),
  imagen text,                       -- ruta dentro del bucket libros-imagenes
  activo boolean not null default true,
  legacy_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_busqueda_idx on public.products
  using gin ((public.normalizar(nombre || ' ' || descripcion)) extensions.gin_trgm_ops);
create index products_categoria_idx on public.products (categoria) where activo;

create table public.price_changes (
  id bigint generated always as identity primary key,
  descripcion text not null,
  productos integer not null,
  hecho_por uuid references auth.users (id),
  detalle jsonb not null,            -- [{id, antes, despues}] para poder revertir
  created_at timestamptz not null default now()
);

-- ---------- Pedidos ----------
create type public.estado_pedido as enum ('pendiente', 'en_proceso', 'listo', 'entregado', 'cancelado');
create sequence public.order_number_seq start 1000;

create table public.orders (
  id bigint generated always as identity primary key,
  numero integer not null unique default nextval('public.order_number_seq'),
  user_id uuid not null references public.profiles (id),
  estado public.estado_pedido not null default 'pendiente',
  total numeric(12, 2) not null,
  created_at timestamptz not null default now(),
  listo_at timestamptz,
  entregado_at timestamptz,
  entregado_por uuid references auth.users (id),
  cancelado_at timestamptz,
  notificado_at timestamptz,
  legacy_id text unique
);
create index orders_user_idx on public.orders (user_id, created_at desc);
create index orders_estado_idx on public.orders (estado, created_at desc);
create index orders_entregado_idx on public.orders (entregado_at) where entregado_at is not null;

create table public.order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders (id) on delete cascade,
  product_id bigint references public.products (id) on delete set null,
  nombre text not null,              -- copia del nombre al momento del pedido
  precio_unitario numeric(12, 2) not null,
  cantidad integer not null check (cantidad > 0)
);
create index order_items_order_idx on public.order_items (order_id);
create index order_items_product_idx on public.order_items (product_id);

create table public.order_events (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders (id) on delete cascade,
  estado public.estado_pedido not null,
  hecho_por uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create index order_events_order_idx on public.order_events (order_id);

-- ---------- Seguridad (RLS) ----------
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.price_changes enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_events enable row level security;

create policy perfil_propio on public.profiles for select using (id = auth.uid() or public.es_staff());
create policy perfil_editar_propio on public.profiles for update using (id = auth.uid())
  with check (id = auth.uid() and rol = public.mi_rol());           -- no puede cambiarse el rol
create policy perfil_admin on public.profiles for update using (public.es_admin());

create policy catalogo_publico on public.products for select using (activo or public.es_staff());
create policy catalogo_admin on public.products for all using (public.es_admin()) with check (public.es_admin());
create policy precios_admin on public.price_changes for select using (public.es_admin());

create policy pedidos_ver on public.orders for select using (user_id = auth.uid() or public.es_staff());
create policy pedidos_staff on public.orders for update using (public.es_staff()) with check (public.es_staff());
create policy items_ver on public.order_items for select
  using (exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.es_staff())));
create policy eventos_ver on public.order_events for select using (public.es_staff());
-- Crear y cancelar pedidos solo a través de las funciones de abajo (precios calculados en el servidor).

-- ---------- Funciones ----------
create or replace function public.crear_pedido(items jsonb) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  pedido public.orders;
  total numeric(12, 2);
begin
  if auth.uid() is null then raise exception 'Tenés que iniciar sesión'; end if;
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) = 0 then raise exception 'El carrito está vacío'; end if;

  select sum(p.precio * (i ->> 'cantidad')::int) into total
  from jsonb_array_elements(items) i
  join public.products p on p.id = (i ->> 'product_id')::bigint and p.activo;
  if total is null or (select count(*) from jsonb_array_elements(items)) <>
     (select count(*) from jsonb_array_elements(items) i join public.products p on p.id = (i ->> 'product_id')::bigint and p.activo)
  then raise exception 'Hay libros del carrito que ya no están disponibles'; end if;

  insert into public.orders (user_id, total) values (auth.uid(), total) returning * into pedido;
  insert into public.order_items (order_id, product_id, nombre, precio_unitario, cantidad)
  select pedido.id, p.id, p.nombre, p.precio, greatest((i ->> 'cantidad')::int, 1)
  from jsonb_array_elements(items) i join public.products p on p.id = (i ->> 'product_id')::bigint;
  insert into public.order_events (order_id, estado, hecho_por) values (pedido.id, 'pendiente', auth.uid());
  return pedido;
end $$;

create or replace function public.cancelar_pedido(pedido_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.orders set estado = 'cancelado', cancelado_at = now()
  where id = pedido_id and user_id = auth.uid() and estado = 'pendiente';
  if not found then raise exception 'Solo se pueden cancelar pedidos pendientes'; end if;
  insert into public.order_events (order_id, estado, hecho_por) values (pedido_id, 'cancelado', auth.uid());
end $$;

-- Cambio de estado (uno o muchos) por empleados/admin, con registro de quién y cuándo.
create or replace function public.cambiar_estado(pedido_ids bigint[], nuevo public.estado_pedido)
returns setof public.orders
language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_staff() then raise exception 'Sin permiso'; end if;
  insert into public.order_events (order_id, estado, hecho_por)
    select o.id, nuevo, auth.uid() from public.orders o where o.id = any (pedido_ids) and o.estado <> nuevo;
  return query
  update public.orders o set
    estado = nuevo,
    listo_at = case when nuevo = 'listo' then now() else o.listo_at end,
    entregado_at = case when nuevo = 'entregado' then now() else o.entregado_at end,
    entregado_por = case when nuevo = 'entregado' then auth.uid() else o.entregado_por end,
    cancelado_at = case when nuevo = 'cancelado' then now() else o.cancelado_at end
  where o.id = any (pedido_ids) and o.estado <> nuevo
  returning o.*;
end $$;

-- Búsqueda permisiva: sin acentos, palabras sueltas, parciales y con errores de tipeo.
create or replace function public.buscar_libros(q text, cat text default null, lim int default 60)
returns setof public.products
language sql stable set search_path = '' as $$
  with t as (select public.normalizar(trim(q)) as q)
  select p.* from public.products p, t
  where p.activo and (cat is null or p.categoria = cat)
    and (
      t.q = ''
      or (select bool_and(public.normalizar(p.nombre || ' ' || p.descripcion) like '%' || w || '%')
          from unnest(string_to_array(t.q, ' ')) w where w <> '')
      or extensions.word_similarity(t.q, public.normalizar(p.nombre)) > 0.45
    )
  order by (t.q <> '' and public.normalizar(p.nombre) like t.q || '%') desc,
           extensions.word_similarity(t.q, public.normalizar(p.nombre)) desc, p.nombre
  limit lim
$$;

-- Cambio masivo de precios (porcentaje o monto fijo), con registro para poder revertir.
create or replace function public.cambiar_precios(modo text, valor numeric, cat text default null, redondeo int default 100)
returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer; det jsonb;
begin
  if not public.es_admin() then raise exception 'Sin permiso'; end if;
  if modo not in ('porcentaje', 'monto') then raise exception 'Modo inválido'; end if;
  with cambios as (
    update public.products p set
      precio = greatest(round((case when modo = 'porcentaje' then p.precio * (1 + valor / 100) else p.precio + valor end) / redondeo) * redondeo, 0),
      updated_at = now()
    from public.products antes
    where antes.id = p.id and (cat is null or p.categoria = cat)
    returning p.id, antes.precio as antes, p.precio as despues
  )
  select count(*), coalesce(jsonb_agg(to_jsonb(cambios)), '[]') into n, det from cambios;
  insert into public.price_changes (descripcion, productos, hecho_por, detalle)
  values (format('%s %s%s%s', case when modo = 'porcentaje' then 'Porcentaje' else 'Monto' end, valor,
                 case when modo = 'porcentaje' then '%' else '' end, coalesce(' en ' || cat, '')), n, auth.uid(), det);
  return n;
end $$;

-- Pedidos posiblemente repetidos: mismo cliente, mismos libros, dentro de N días.
create or replace view public.pedidos_repetidos with (security_invoker = true) as
with firmas as (
  select o.id, o.numero, o.user_id, o.created_at, o.estado,
         string_agg(i.product_id::text || 'x' || i.cantidad, ',' order by i.product_id) as firma
  from public.orders o join public.order_items i on i.order_id = o.id
  where o.estado <> 'cancelado'
  group by o.id
)
select a.id, a.numero, a.user_id, a.created_at, b.numero as repite_a, b.created_at as repite_fecha
from firmas a join firmas b
  on a.user_id = b.user_id and a.firma = b.firma and a.id > b.id
 and a.created_at - b.created_at < interval '15 days';

grant execute on function public.crear_pedido, public.cancelar_pedido, public.cambiar_estado,
  public.buscar_libros, public.cambiar_precios to authenticated;
grant execute on function public.buscar_libros to anon;
revoke execute on function public.crear_pedido, public.cancelar_pedido, public.cambiar_estado, public.cambiar_precios from anon, public;
