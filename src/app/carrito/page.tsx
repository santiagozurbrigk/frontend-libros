"use client";

import Link from "next/link";
import { useState } from "react";
import { supabaseNavegador } from "@/lib/supabase/client";
import { useCarrito, useSesion } from "@/components/providers";
import { Aviso, Boton, Tarjeta, Vacio } from "@/components/ui";
import { IconoCheck, IconoLibro, IconoMas, IconoMenos, IconoX } from "@/components/iconos";
import { imagenLibro, precio } from "@/lib/util";

export default function Page() {
  const { lineas, total, cantidad, cambiar, quitar, vaciar } = useCarrito();
  const { user, perfil } = useSesion();
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [repetido, setRepetido] = useState<number | null>(null);
  const [hecho, setHecho] = useState<number | null>(null);

  async function confirmar(forzar = false) {
    if (!user) { window.location.href = "/ingresar?volver=/carrito"; return; }
    setError(""); setCargando(true);
    const supabase = supabaseNavegador();
    if (!forzar) {
      // ¿Ya hay un pedido activo con exactamente los mismos libros en los últimos 15 días?
      const desde = new Date(Date.now() - 15 * 864e5).toISOString();
      const { data } = await supabase.from("orders").select("numero,order_items(product_id,cantidad)")
        .eq("user_id", user.id).in("estado", ["pendiente", "en_proceso", "listo"]).gte("created_at", desde);
      const firma = (xs: { product_id: number | null; cantidad: number }[]) => xs.map((x) => `${x.product_id}x${x.cantidad}`).sort().join(",");
      const mia = firma(lineas.map((l) => ({ product_id: l.id, cantidad: l.cantidad })));
      const igual = (data as { numero: number; order_items: { product_id: number; cantidad: number }[] }[] | null)?.find((o) => firma(o.order_items) === mia);
      if (igual) { setRepetido(igual.numero); setCargando(false); return; }
    }
    const { data, error } = await supabase.rpc("crear_pedido", { items: lineas.map((l) => ({ product_id: l.id, cantidad: l.cantidad })) });
    setCargando(false);
    if (error) { setError(error.message); return; }
    const pedido = data as { id: number; numero: number };
    fetch("/api/pedidos/confirmacion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: pedido.id }) }).catch(() => {});
    vaciar();
    setHecho(pedido.numero);
  }

  if (hecho) return (
    <div className="mx-auto max-w-md py-10 text-center">
      <div className="mx-auto grid size-16 place-items-center rounded-full bg-emerald-100 text-emerald-600"><IconoCheck className="size-8" /></div>
      <h1 className="mt-5 text-2xl font-bold">¡Pedido #{hecho} confirmado!</h1>
      <p className="mt-2 text-slate-600">Te mandamos el detalle a <b>{perfil?.email}</b>. Te vamos a avisar por email cuando esté listo para retirar.</p>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
        <Link href="/mis-pedidos" className="inline-flex h-11 items-center justify-center rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white">Ver mis pedidos</Link>
        <Link href="/" className="inline-flex h-11 items-center justify-center rounded-xl bg-white px-5 text-sm font-semibold text-slate-700 ring-1 ring-slate-300">Seguir comprando</Link>
      </div>
    </div>
  );

  if (!lineas.length) return (
    <Vacio titulo="Tu carrito está vacío" texto="Buscá tus libros en el catálogo y agregalos al carrito.">
      <Link href="/" className="inline-flex h-11 items-center rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white">Ir al catálogo</Link>
    </Vacio>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div>
        <h1 className="mb-4 text-2xl font-bold tracking-tight">Tu carrito</h1>
        <Tarjeta className="divide-y divide-slate-100">
          {lineas.map((l) => {
            const img = imagenLibro(l.imagen);
            return (
              <div key={l.id} className="flex gap-3 p-3 sm:p-4">
                <div className="h-20 w-15 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {img ? <img src={img} alt="" className="size-full object-cover" /> : <div className="grid size-full place-items-center text-slate-300"><IconoLibro /></div>}
                </div>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold leading-snug">{l.nombre}</p>
                    <button onClick={() => quitar(l.id)} aria-label={`Quitar ${l.nombre}`} className="-m-1 grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"><IconoX className="size-4" /></button>
                  </div>
                  <div className="mt-auto flex items-center justify-between pt-2">
                    <div className="flex items-center rounded-xl ring-1 ring-slate-300">
                      <button onClick={() => cambiar(l.id, l.cantidad - 1)} aria-label="Uno menos" className="grid size-9 place-items-center text-slate-600"><IconoMenos className="size-4" /></button>
                      <span className="w-8 text-center text-sm font-semibold">{l.cantidad}</span>
                      <button onClick={() => cambiar(l.id, l.cantidad + 1)} aria-label="Uno más" className="grid size-9 place-items-center text-slate-600"><IconoMas className="size-4" /></button>
                    </div>
                    <span className="font-bold">{precio(l.precio * l.cantidad)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </Tarjeta>
      </div>
      <div className="lg:pt-12">
        <Tarjeta className="sticky top-20 space-y-4 p-5">
          <div className="flex justify-between text-sm text-slate-600"><span>{cantidad} libro{cantidad === 1 ? "" : "s"}</span></div>
          <div className="flex items-baseline justify-between"><span className="font-semibold">Total</span><span className="text-2xl font-bold">{precio(total)}</span></div>
          <p className="text-xs text-slate-500">Pagás al retirar en el local. Te avisamos por email cuando esté listo.</p>
          {error && <Aviso>{error}</Aviso>}
          {repetido ? (
            <div className="space-y-3">
              <Aviso tipo="info">Ya tenés un pedido activo con estos mismos libros (#{repetido}). ¿Querés hacer otro igual?</Aviso>
              <div className="flex gap-2">
                <Boton variante="secundario" className="flex-1" onClick={() => setRepetido(null)}>No</Boton>
                <Boton className="flex-1" cargando={cargando} onClick={() => { setRepetido(null); confirmar(true); }}>Sí, hacerlo</Boton>
              </div>
            </div>
          ) : (
            <Boton tam="lg" className="w-full" cargando={cargando} onClick={() => confirmar()}>
              {user ? "Confirmar pedido" : "Ingresá para confirmar"}
            </Boton>
          )}
        </Tarjeta>
      </div>
    </div>
  );
}
