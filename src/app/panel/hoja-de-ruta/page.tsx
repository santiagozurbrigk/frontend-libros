"use client";

import { useEffect, useState } from "react";
import { supabaseNavegador } from "@/lib/supabase/client";
import type { Estado } from "@/lib/tipos";
import { cx, ESTADOS, fecha, hoyAR, sumarDias } from "@/lib/util";
import { Tarjeta, Vacio } from "@/components/ui";
import { BarraImprimir, CampoFecha } from "@/components/encabezado-impresion";

type Fila = { product_id: number | null; nombre: string; paginas: number | null; categoria: string | null; copias: number; pedidos: { numero: number; cantidad: number }[] };
type Hoja = { pedidos: number; copias: number; libros: Fila[] };

// Lista de libros a imprimir con cantidades (cada libro una sola vez) y en qué pedidos va cada copia.
export default function HojaDeRuta() {
  const supabase = supabaseNavegador();
  const hoy = hoyAR();
  const [desde, setDesde] = useState(sumarDias(hoy, -1));
  const [hasta, setHasta] = useState(hoy);
  const [estados, setEstados] = useState<Estado[]>(["pendiente", "en_proceso"]);
  const [h, setH] = useState<Hoja | null>(null);
  const [hechos, setHechos] = useState<Set<string>>(new Set());

  useEffect(() => {
    setH(null);
    supabase.rpc("hoja_de_ruta", { desde, hasta, estados }).then(({ data }) => setH(data as Hoja));
  }, [desde, hasta, estados, supabase]);

  const alternar = (e: Estado) => setEstados(estados.includes(e) ? estados.filter((x) => x !== e) : [...estados, e]);
  const clave = (f: Fila) => `${f.product_id}-${f.nombre}`;

  return (
    <div className="space-y-4">
      <BarraImprimir titulo="Hoja de ruta de impresión">
        <CampoFecha etiqueta="Desde" valor={desde} onChange={setDesde} />
        <CampoFecha etiqueta="Hasta" valor={hasta} onChange={setHasta} />
      </BarraImprimir>
      <div className="flex flex-wrap items-center gap-2 text-sm print:hidden">
        <span className="text-slate-500">Incluir pedidos:</span>
        {(["pendiente", "en_proceso", "listo"] as Estado[]).map((e) => (
          <button key={e} onClick={() => alternar(e)} className={cx("rounded-full px-3 py-1.5 font-medium", estados.includes(e) ? "bg-slate-900 text-white" : "bg-white ring-1 ring-slate-200")}>{ESTADOS[e].texto}</button>
        ))}
      </div>
      <p className="hidden text-sm print:block">Pedidos del {fecha(desde + "T12:00:00")} al {fecha(hasta + "T12:00:00")}</p>
      {h && (
        <div className="grid grid-cols-3 gap-3">
          <Tarjeta className="p-4"><p className="text-xs text-slate-500">Pedidos</p><p className="text-2xl font-bold">{h.pedidos}</p></Tarjeta>
          <Tarjeta className="p-4"><p className="text-xs text-slate-500">Títulos distintos</p><p className="text-2xl font-bold">{h.libros.length}</p></Tarjeta>
          <Tarjeta className="p-4"><p className="text-xs text-slate-500">Copias a imprimir</p><p className="text-2xl font-bold">{h.copias}</p></Tarjeta>
        </div>
      )}
      {!h ? <div className="h-40 animate-pulse rounded-2xl bg-slate-200" /> : h.libros.length === 0 ? <Vacio titulo="No hay libros para imprimir en ese rango" /> : (
        <Tarjeta className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr><th className="w-10 px-3 py-2 print:hidden">Hecho</th><th className="px-3 py-2">Libro</th><th className="px-3 py-2 text-right">Copias</th><th className="px-3 py-2">Va en los pedidos (orden de armado)</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {h.libros.map((f) => (
                <tr key={clave(f)} className={cx("align-top", hechos.has(clave(f)) && "opacity-40")}>
                  <td className="px-3 py-2 print:hidden"><input type="checkbox" className="size-5 accent-emerald-600" checked={hechos.has(clave(f))} onChange={() => { const s = new Set(hechos); if (s.has(clave(f))) s.delete(clave(f)); else s.add(clave(f)); setHechos(s); }} /></td>
                  <td className="px-3 py-2"><p className="font-semibold">{f.nombre}</p><p className="text-xs text-slate-500">{f.categoria === "ingles" ? "Inglés" : f.categoria === "escolares" ? "Escolar" : ""}</p></td>
                  <td className="px-3 py-2 text-right text-lg font-bold tabular-nums">{f.copias}</td>
                  <td className="px-3 py-2 tabular-nums text-slate-700">{f.pedidos.map((p) => `#${p.numero}${p.cantidad > 1 ? ` (x${p.cantidad})` : ""}`).join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Tarjeta>
      )}
    </div>
  );
}
