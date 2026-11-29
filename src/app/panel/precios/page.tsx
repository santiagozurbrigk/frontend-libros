"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabaseNavegador } from "@/lib/supabase/client";
import type { Categoria, Libro } from "@/lib/tipos";
import { cx, fechaHora, precio } from "@/lib/util";
import { Aviso, Boton, Campo, Tarjeta } from "@/components/ui";

type Cambio = { id: number; descripcion: string; productos: number; created_at: string; revertido_at: string | null };

// Misma cuenta que la función cambiar_precios de la base, para mostrar la vista previa.
const calcular = (p: number, modo: string, valor: number, redondeo: number) =>
  Math.max(Math.round((modo === "porcentaje" ? p * (1 + valor / 100) : p + valor) / redondeo) * redondeo, 0);

export default function Precios() {
  const supabase = supabaseNavegador();
  const [modo, setModo] = useState<"porcentaje" | "monto">("porcentaje");
  const [valor, setValor] = useState("");
  const [cat, setCat] = useState<Categoria | "">("");
  const [redondeo, setRedondeo] = useState(100);
  const [libros, setLibros] = useState<Libro[]>([]);
  const [historial, setHistorial] = useState<Cambio[]>([]);
  const [confirmar, setConfirmar] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  const [msg, setMsg] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  const cargar = useCallback(async () => {
    const rs = await Promise.all(["escolares", "ingles"].map((c) => supabase.from("products").select("id,nombre,precio,categoria").eq("categoria", c).order("nombre")));
    setLibros(rs.flatMap((r) => (r.data as Libro[]) ?? []));
    const { data } = await supabase.from("price_changes").select("id,descripcion,productos,created_at,revertido_at").order("created_at", { ascending: false }).limit(20);
    setHistorial((data as Cambio[]) ?? []);
  }, [supabase]);
  useEffect(() => { cargar(); }, [cargar]);

  const v = Number(valor);
  const afectados = useMemo(() => libros.filter((l) => !cat || l.categoria === cat), [libros, cat]);
  const muestra = afectados.slice(0, 8).map((l) => ({ ...l, nuevo: calcular(Number(l.precio), modo, v, redondeo) }));

  async function aplicar() {
    setTrabajando(true); setMsg(null);
    const { data, error } = await supabase.rpc("cambiar_precios", { modo, valor: v, cat: cat || null, redondeo });
    setTrabajando(false); setConfirmar(false);
    if (error) { setMsg({ tipo: "error", texto: error.message }); return; }
    setMsg({ tipo: "ok", texto: `Se actualizaron ${data} precios. Si fue un error, podés revertirlo desde el historial.` });
    setValor(""); cargar();
  }

  async function revertir(id: number) {
    const { data, error } = await supabase.rpc("revertir_precios", { cambio_id: id });
    setMsg(error ? { tipo: "error", texto: error.message } : { tipo: "ok", texto: `Se revirtieron ${data} precios.` });
    cargar();
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold tracking-tight">Cambio masivo de precios</h1>
      {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
      <Tarjeta className="space-y-4 p-5">
        <div className="inline-flex rounded-xl bg-slate-100 p-1">
          {(["porcentaje", "monto"] as const).map((m) => <button key={m} onClick={() => setModo(m)} className={cx("rounded-lg px-4 py-2 text-sm font-semibold", modo === m ? "bg-white shadow-sm" : "text-slate-600")}>{m === "porcentaje" ? "Porcentaje (%)" : "Monto fijo ($)"}</button>)}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Campo etiqueta={modo === "porcentaje" ? "Porcentaje (ej: 15 o -10)" : "Monto (ej: 500 o -300)"} type="number" step="any" value={valor} onChange={(e) => setValor(e.target.value)} />
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Aplicar a</span>
            <select value={cat} onChange={(e) => setCat(e.target.value as Categoria | "")} className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3">
              <option value="">Todos los libros</option><option value="escolares">Solo escolares</option><option value="ingles">Solo inglés</option>
            </select>
          </label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Redondear a</span>
            <select value={redondeo} onChange={(e) => setRedondeo(Number(e.target.value))} className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3">
              {[1, 10, 50, 100, 500].map((r) => <option key={r} value={r}>${r}</option>)}
            </select>
          </label>
        </div>
        {valor !== "" && v !== 0 && (
          <div className="rounded-xl bg-slate-50 p-4">
            <p className="mb-2 text-sm font-semibold">Vista previa · {afectados.length} libros afectados</p>
            <table className="w-full text-sm"><tbody>
              {muestra.map((l) => <tr key={l.id}><td className="py-1 pr-3">{l.nombre}</td><td className="text-right tabular-nums text-slate-500">{precio(l.precio)}</td><td className="w-8 text-center text-slate-400">→</td><td className="text-right font-semibold tabular-nums">{precio(l.nuevo)}</td></tr>)}
            </tbody></table>
            {afectados.length > muestra.length && <p className="mt-1 text-xs text-slate-500">…y {afectados.length - muestra.length} más.</p>}
          </div>
        )}
        {confirmar ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">¿Confirmás el cambio de {afectados.length} precios?</span>
            <Boton variante="secundario" onClick={() => setConfirmar(false)}>No</Boton>
            <Boton cargando={trabajando} onClick={aplicar}>Sí, aplicar</Boton>
          </div>
        ) : <Boton disabled={valor === "" || v === 0} onClick={() => setConfirmar(true)}>Aplicar cambio</Boton>}
      </Tarjeta>

      <Tarjeta className="p-5">
        <p className="mb-3 font-semibold">Historial de cambios</p>
        {historial.length === 0 ? <p className="text-sm text-slate-500">Todavía no hubo cambios masivos.</p> : (
          <ul className="divide-y divide-slate-100 text-sm">
            {historial.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center gap-3 py-2">
                <span className="font-medium">{h.descripcion}</span><span className="text-slate-500">{h.productos} libros · {fechaHora(h.created_at)}</span>
                <span className="ml-auto">{h.revertido_at ? <span className="text-xs text-slate-500">Revertido</span> : <Boton tam="sm" variante="peligro" onClick={() => revertir(h.id)}>Revertir</Boton>}</span>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>
    </div>
  );
}
