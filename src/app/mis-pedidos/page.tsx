"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { supabaseNavegador } from "@/lib/supabase/client";
import { useSesion } from "@/components/providers";
import { Aviso, Boton, EstadoChip, Tarjeta, Vacio } from "@/components/ui";
import type { Pedido } from "@/lib/tipos";
import { fechaHora, precio } from "@/lib/util";

export default function Page() {
  const { user } = useSesion();
  const [pedidos, setPedidos] = useState<Pedido[] | null>(null);
  const [cancelando, setCancelando] = useState<number | null>(null);
  const [confirmar, setConfirmar] = useState<number | null>(null);
  const [error, setError] = useState("");

  const cargar = useCallback(async () => {
    if (!user) return;
    const { data } = await supabaseNavegador().from("orders").select("*, items:order_items(*)")
      .eq("user_id", user.id).order("created_at", { ascending: false }).limit(100);
    setPedidos((data as Pedido[]) ?? []);
  }, [user]);
  useEffect(() => { cargar(); }, [cargar]);

  async function cancelar(id: number) {
    setCancelando(id); setError("");
    const { error } = await supabaseNavegador().rpc("cancelar_pedido", { pedido_id: id });
    setCancelando(null); setConfirmar(null);
    if (error) setError(error.message.includes("pendientes") ? "Ese pedido ya está en preparación y no se puede cancelar." : error.message);
    cargar();
  }

  if (!pedidos) return <div className="space-y-3">{[1, 2, 3].map((i) => <div key={i} className="h-32 animate-pulse rounded-2xl bg-slate-200" />)}</div>;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-bold tracking-tight">Mis pedidos</h1>
      {error && <Aviso>{error}</Aviso>}
      {pedidos.length === 0 ? (
        <Vacio titulo="Todavía no hiciste pedidos">
          <Link href="/" className="inline-flex h-11 items-center rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white">Ir al catálogo</Link>
        </Vacio>
      ) : pedidos.map((p) => (
        <Tarjeta key={p.id} className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-lg font-bold">Pedido #{p.numero}</p>
              <p className="text-xs text-slate-500">{fechaHora(p.created_at)}</p>
            </div>
            <EstadoChip estado={p.estado} />
          </div>
          <ul className="mt-3 space-y-1 text-sm text-slate-700">
            {p.items.map((i) => <li key={i.id} className="flex justify-between gap-3"><span>{i.nombre}</span><span className="shrink-0 text-slate-500">x{i.cantidad}</span></li>)}
          </ul>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <span className="font-bold">{precio(p.total)}</span>
            {p.estado === "pendiente" && (confirmar === p.id ? (
              <div className="flex items-center gap-2">
                <span className="text-sm text-slate-600">¿Cancelar el pedido?</span>
                <Boton tam="sm" variante="secundario" onClick={() => setConfirmar(null)}>No</Boton>
                <Boton tam="sm" variante="peligro" cargando={cancelando === p.id} onClick={() => cancelar(p.id)}>Sí, cancelar</Boton>
              </div>
            ) : (
              <Boton tam="sm" variante="peligro" onClick={() => setConfirmar(p.id)}>Cancelar pedido</Boton>
            ))}
            {p.estado === "listo" && <span className="text-sm font-medium text-emerald-700">¡Ya podés retirarlo!</span>}
          </div>
        </Tarjeta>
      ))}
    </div>
  );
}
