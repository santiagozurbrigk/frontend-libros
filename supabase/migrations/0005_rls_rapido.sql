-- Las políticas evalúan el rol una sola vez por consulta (select ...) en lugar de una vez por fila.
drop policy perfil_propio on public.profiles;
create policy perfil_propio on public.profiles for select using (id = (select auth.uid()) or (select public.es_staff()));
drop policy perfil_editar_propio on public.profiles;
create policy perfil_editar_propio on public.profiles for update using (id = (select auth.uid()))
  with check (id = (select auth.uid()) and rol = (select public.mi_rol()));
drop policy perfil_admin on public.profiles;
create policy perfil_admin on public.profiles for update using ((select public.es_admin()));

drop policy catalogo_publico on public.products;
create policy catalogo_publico on public.products for select using (activo or (select public.es_staff()));
drop policy catalogo_admin on public.products;
create policy catalogo_admin on public.products for all using ((select public.es_admin())) with check ((select public.es_admin()));
drop policy precios_admin on public.price_changes;
create policy precios_admin on public.price_changes for select using ((select public.es_admin()));

drop policy pedidos_ver on public.orders;
create policy pedidos_ver on public.orders for select using (user_id = (select auth.uid()) or (select public.es_staff()));
drop policy pedidos_staff on public.orders;
create policy pedidos_staff on public.orders for update using ((select public.es_staff())) with check ((select public.es_staff()));
drop policy items_ver on public.order_items;
create policy items_ver on public.order_items for select
  using ((select public.es_staff()) or exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select auth.uid())));
drop policy eventos_ver on public.order_events;
create policy eventos_ver on public.order_events for select using ((select public.es_staff()));
