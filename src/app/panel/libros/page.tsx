"use client";

import { useCallback, useEffect, useState } from "react";
import { supabaseNavegador } from "@/lib/supabase/client";
import type { Categoria, Libro } from "@/lib/tipos";
import { cx, imagenLibro, precio } from "@/lib/util";
import { Aviso, Boton, Campo, Tarjeta, Vacio } from "@/components/ui";
import { IconoBuscar, IconoLibro, IconoMas, IconoX } from "@/components/iconos";

type Form = { id?: number; nombre: string; descripcion: string; precio: string; paginas: string; categoria: Categoria; activo: boolean; imagen: string | null };
const NUEVO: Form = { nombre: "", descripcion: "", precio: "", paginas: "", categoria: "escolares", activo: true, imagen: null };

export default function Libros() {
  const supabase = supabaseNavegador();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<Categoria | "">("");
  const [verInactivos, setVerInactivos] = useState(false);
  const [libros, setLibros] = useState<Libro[] | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  const cargar = useCallback(async () => {
    let consulta = supabase.from("products").select("*").order("nombre").limit(1000);
    if (q.trim()) consulta = consulta.ilike("nombre", `%${q.trim()}%`);
    if (cat) consulta = consulta.eq("categoria", cat);
    if (!verInactivos) consulta = consulta.eq("activo", true);
    const { data } = await consulta;
    setLibros((data as Libro[]) ?? []);
  }, [supabase, q, cat, verInactivos]);
  useEffect(() => { const t = setTimeout(cargar, 250); return () => clearTimeout(t); }, [cargar]);

  function editar(l?: Libro) {
    setError(""); setArchivo(null);
    setForm(l ? { id: l.id, nombre: l.nombre, descripcion: l.descripcion, precio: String(l.precio), paginas: String(l.paginas), categoria: l.categoria, activo: l.activo, imagen: l.imagen } : { ...NUEVO });
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setGuardando(true); setError("");
    let imagen = form.imagen;
    if (archivo) {
      const ext = archivo.name.split(".").pop()?.toLowerCase() || "jpg";
      const ruta = `productos/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage.from("libros-imagenes").upload(ruta, archivo, { contentType: archivo.type, cacheControl: "31536000" });
      if (error) { setError("No se pudo subir la imagen: " + error.message); setGuardando(false); return; }
      imagen = ruta;
    }
    const datos = {
      nombre: form.nombre.trim(), descripcion: form.descripcion.trim(), precio: Number(form.precio), paginas: Number(form.paginas || 0),
      categoria: form.categoria, activo: form.activo, imagen, updated_at: new Date().toISOString(),
    };
    const { error } = form.id ? await supabase.from("products").update(datos).eq("id", form.id) : await supabase.from("products").insert(datos);
    setGuardando(false);
    if (error) { setError(error.message); return; }
    setForm(null);
    cargar();
  }

  const vistaPrevia = archivo ? URL.createObjectURL(archivo) : imagenLibro(form?.imagen ?? null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Libros</h1>
        <Boton onClick={() => editar()}><IconoMas className="size-4" /> Nuevo libro</Boton>
      </div>
      <Tarjeta className="flex flex-wrap items-center gap-3 p-3">
        <div className="relative min-w-60 flex-1">
          <IconoBuscar className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o código" className="h-11 w-full rounded-xl border border-slate-300 pl-10 pr-3 outline-none focus:border-indigo-500" />
        </div>
        <select value={cat} onChange={(e) => setCat(e.target.value as Categoria | "")} className="h-11 rounded-xl border border-slate-300 bg-white px-3">
          <option value="">Todas las categorías</option><option value="escolares">Escolares</option><option value="ingles">Inglés</option>
        </select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={verInactivos} onChange={(e) => setVerInactivos(e.target.checked)} className="size-4 accent-indigo-600" /> Ver ocultos</label>
      </Tarjeta>

      {!libros ? <div className="h-40 animate-pulse rounded-2xl bg-slate-200" /> : libros.length === 0 ? <Vacio titulo="No hay libros con ese filtro" /> : (
        <Tarjeta className="divide-y divide-slate-100">
          <p className="px-4 py-2 text-xs text-slate-500">{libros.length} libro{libros.length === 1 ? "" : "s"}{libros.length === 1000 ? " (mostrando los primeros 1000, filtrá para ver más)" : ""}</p>
          {libros.map((l) => {
            const img = imagenLibro(l.imagen);
            return (
              <button key={l.id} onClick={() => editar(l)} className={cx("flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50", !l.activo && "opacity-50")}>
                <div className="h-14 w-10 shrink-0 overflow-hidden rounded bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {img ? <img src={img} alt="" loading="lazy" className="size-full object-cover" /> : <IconoLibro className="m-auto mt-4 size-5 text-slate-300" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{l.nombre}</p>
                  <p className="truncate text-xs text-slate-500">{l.categoria === "ingles" ? "Inglés" : "Escolar"} · {l.paginas} pág. {!l.activo && "· oculto"}</p>
                </div>
                <span className="font-semibold tabular-nums">{precio(l.precio)}</span>
              </button>
            );
          })}
        </Tarjeta>
      )}

      {form && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4" onClick={() => setForm(null)}>
          <form onSubmit={guardar} onClick={(e) => e.stopPropagation()} className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">{form.id ? "Editar libro" : "Nuevo libro"}</h2>
              <button type="button" onClick={() => setForm(null)} aria-label="Cerrar" className="grid size-9 place-items-center rounded-lg hover:bg-slate-100"><IconoX /></button>
            </div>
            <div className="space-y-3">
              {error && <Aviso>{error}</Aviso>}
              <Campo etiqueta="Nombre (incluí el código, ej: MATEMATICA 1 W310)" required value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
              <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Descripción</span>
                <textarea rows={3} value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} className="w-full rounded-xl border border-slate-300 p-3 text-[15px] outline-none focus:border-indigo-500" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <Campo etiqueta="Precio ($)" type="number" min={0} step={1} required value={form.precio} onChange={(e) => setForm({ ...form, precio: e.target.value })} />
                <Campo etiqueta="Páginas" type="number" min={0} value={form.paginas} onChange={(e) => setForm({ ...form, paginas: e.target.value })} />
              </div>
              <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Categoría</span>
                <select value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value as Categoria })} className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3">
                  <option value="escolares">Escolares</option><option value="ingles">Inglés</option>
                </select>
              </label>
              <div className="flex items-center gap-4">
                <div className="h-28 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {vistaPrevia && <img src={vistaPrevia} alt="" className="size-full object-cover" />}
                </div>
                <label className="text-sm"><span className="mb-1.5 block font-medium text-slate-700">Imagen de tapa</span>
                  <input type="file" accept="image/*" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} className="text-sm" />
                </label>
              </div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.activo} onChange={(e) => setForm({ ...form, activo: e.target.checked })} className="size-4 accent-indigo-600" /> Visible en el catálogo</label>
            </div>
            <div className="mt-5 flex gap-2">
              <Boton type="button" variante="secundario" className="flex-1" onClick={() => setForm(null)}>Cancelar</Boton>
              <Boton type="submit" className="flex-1" cargando={guardando}>Guardar</Boton>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
