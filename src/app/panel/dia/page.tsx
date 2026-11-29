"use client";

import { useEffect, useState } from "react";
import { supabaseNavegador } from "@/lib/supabase/client";
import type { Pedido } from "@/lib/tipos";
import { fecha, hoyAR, precio, ESTADOS } from "@/lib/util";
import { Boton, Tarjeta, Vacio } from "@/components/ui";
import { BarraImprimir, CampoFecha } from "@/components/encabezado-impresion";
import { imprimirEtiquetas } from "@/lib/panel";

// Pedidos que ingresaron un día cualquiera (hoy o del historial), para imprimir.
export default function PedidosDelDia() {
  const supabase = supabaseNavegador();
  const [dia, setDia] = useState(hoyAR());
  const [pedidos, setPedidos] = useState<Pedido[] | null>(null);
  useEffect(() => {
    setPedidos(null);
    supabase.rpc("buscar_pedidos", { q: "", est: null, desde: dia, hasta: dia, lim: 1000, off: 0 })
      .then(({ data }) => setPedidos(((data as { pedidos: Pedido[] })?.pedidos ?? []).slice().reverse()));
  }, [dia, supabase]);
  const total = pedidos?.filter((p) => p.estado !== "cancelado").reduce((a, p) => a + Number(p.total), 0) ?? 0;

  return (
    <div className="space-y-4">
      <BarraImprimir titulo={`Pedidos ingresados el ${fecha(dia + "T12:00:00")}`}>
        <CampoFecha etiqueta="Día" valor={dia} onChange={setDia} />
        {pedidos && pedidos.length > 0 && <Boton variante="secundario" onClick={() => imprimirEtiquetas(pedidos.filter((p) => p.estado !== "cancelado").map((p) => p.numero))}>Etiquetas del día</Boton>}
      </BarraImprimir>
      {pedidos && <p className="text-sm text-slate-600">{pedidos.length} pedidos · {precio(total)} (sin cancelados)</p>}
      {!pedidos ? <div className="h-40 animate-pulse rounded-2xl bg-slate-200" /> : pedidos.length === 0 ? <Vacio titulo="No entraron pedidos ese día" /> : (
        <Tarjeta className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr><th className="px-3 py-2">Pedido</th><th className="px-3 py-2">Cliente</th><th className="px-3 py-2">Libros</th><th className="px-3 py-2 text-right">Total</th><th className="px-3 py-2">Estado</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pedidos.map((p) => (
                <tr key={p.id} className="align-top break-inside-avoid">
                  <td className="px-3 py-2"><p className="font-bold tabular-nums">#{p.numero}</p><p className="text-xs text-slate-500">{new Date(p.created_at).toLocaleTimeString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit" })}</p></td>
                  <td className="px-3 py-2"><p className="font-medium">{p.cliente?.nombre}</p><p className="tabular-nums text-slate-500">{p.cliente?.telefono}</p></td>
                  <td className="px-3 py-2">{p.items.map((i) => <p key={i.id}>{i.nombre} <span className="text-slate-500">x{i.cantidad}</span></p>)}</td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">{precio(p.total)}</td>
                  <td className="px-3 py-2 text-xs">{ESTADOS[p.estado].texto}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Tarjeta>
      )}
    </div>
  );
}
