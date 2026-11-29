"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { supabaseNavegador } from "@/lib/supabase/client";
import type { Categoria, Libro } from "@/lib/tipos";
import { cx, normalizar, precio } from "@/lib/util";
import { TarjetaLibro } from "@/components/tarjeta-libro";
import { useCarrito } from "@/components/providers";
import { IconoBuscar, IconoX } from "@/components/iconos";
import { Spinner, Vacio } from "@/components/ui";

const CAMPOS = "id,nombre,descripcion,precio,paginas,categoria,imagen,activo";
const POR_PAGINA = 48;

export default function Page() {
  return <Suspense><Catalogo /></Suspense>;
}

function Catalogo() {
  const supabase = supabaseNavegador();
  const router = useRouter();
  const params = useSearchParams();
  const cat = (params.get("cat") as Categoria | null) ?? null;
  const [todos, setTodos] = useState<(Libro & { _busqueda?: string })[] | null>(null);
  const [q, setQ] = useState(params.get("q") ?? "");
  const [resultado, setResultado] = useState<Libro[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [mostrar, setMostrar] = useState(POR_PAGINA);
  const { cantidad, total } = useCarrito();

  useEffect(() => {
    // Cada categoría tiene menos de 1000 libros (límite por consulta).
    Promise.all(["escolares", "ingles"].map((c) =>
      supabase.from("products").select(CAMPOS).eq("activo", true).eq("categoria", c).order("nombre"),
    )).then((r) => setTodos(r.flatMap((x) => (x.data as Libro[]) ?? []).map((l) => ({ ...l, _busqueda: normalizar(`${l.nombre} ${l.descripcion}`) }))));
  }, [supabase]);

  // Búsqueda: primero instantánea entre los libros cargados (sin acentos, palabras sueltas en cualquier orden);
  // si no hay coincidencias, se consulta al servidor que tolera errores de tipeo.
  const local = useMemo(() => {
    const palabras = normalizar(q).split(" ").filter(Boolean);
    if (!palabras.length || !todos) return null;
    return todos.filter((l) => (!cat || l.categoria === cat) && palabras.every((w) => l._busqueda!.includes(w)));
  }, [q, cat, todos]);

  useEffect(() => {
    const texto = q.trim();
    if (!texto || !local || local.length > 0) { setResultado(null); setBuscando(false); return; }
    setBuscando(true);
    const t = setTimeout(async () => {
      const { data } = await supabase.rpc("buscar_libros", { q: texto, cat, lim: 200 });
      setResultado((data as Libro[]) ?? []);
      setBuscando(false);
    }, 300);
    return () => clearTimeout(t);
  }, [q, cat, local, supabase]);

  useEffect(() => setMostrar(POR_PAGINA), [q, cat]);

  const lista = useMemo(() => resultado ?? local ?? (todos ?? []).filter((l) => !cat || l.categoria === cat), [resultado, local, todos, cat]);
  const conteo = (c: Categoria | null) => (todos ?? []).filter((l) => !c || l.categoria === c).length;

  const elegir = (c: Categoria | null) => {
    const p = new URLSearchParams(params);
    if (c) p.set("cat", c); else p.delete("cat");
    router.replace(`/?${p}`, { scroll: false });
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-600 px-5 py-8 text-white sm:px-8">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Reservá tus libros</h1>
        <p className="mt-1 max-w-xl text-indigo-100">Elegí los libros, confirmá el pedido y te avisamos por email cuando esté listo para retirar.</p>
        <div className="relative mt-5 max-w-2xl">
          <IconoBuscar className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            type="search"
            inputMode="search"
            enterKeyHint="search"
            placeholder="Buscá por nombre, materia o código (ej: matemática 1, W102)"
            aria-label="Buscar libros"
            className="h-13 w-full rounded-2xl bg-white pl-12 pr-12 text-base text-slate-900 shadow-lg outline-none placeholder:text-slate-400 focus:ring-4 focus:ring-white/40"
          />
          {q && (
            <button onClick={() => setQ("")} aria-label="Borrar búsqueda" className="absolute right-3 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-slate-500 hover:bg-slate-100">
              {buscando ? <Spinner /> : <IconoX className="size-4" />}
            </button>
          )}
        </div>
      </section>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {([[null, "Todos"], ["escolares", "Escolares"], ["ingles", "Inglés"]] as const).map(([c, texto]) => (
          <button key={texto} onClick={() => elegir(c)} className={cx(
            "shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition",
            cat === c ? "bg-slate-900 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100",
          )}>
            {texto} {todos && <span className="ml-1 opacity-60">{conteo(c)}</span>}
          </button>
        ))}
      </div>

      {!todos ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => <div key={i} className="aspect-[3/5] animate-pulse rounded-2xl bg-slate-200" />)}
        </div>
      ) : buscando ? (
        <p className="flex items-center gap-2 text-sm text-slate-500"><Spinner /> Buscando nombres parecidos…</p>
      ) : lista.length === 0 ? (
        <Vacio titulo="No encontramos libros" texto={q ? `No hay resultados para "${q}". Probá con otra palabra o con el código del libro.` : "No hay libros en esta categoría."} />
      ) : (
        <>
          {q.trim() && !buscando && <p className="text-sm text-slate-500">{lista.length} resultado{lista.length === 1 ? "" : "s"} para “{q.trim()}”{resultado ? " (incluye nombres parecidos)" : ""}</p>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {lista.slice(0, mostrar).map((l) => <TarjetaLibro key={l.id} libro={l} />)}
          </div>
          {lista.length > mostrar && (
            <div className="flex justify-center">
              <button onClick={() => setMostrar(mostrar + POR_PAGINA)} className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50">
                Ver más libros ({lista.length - mostrar} restantes)
              </button>
            </div>
          )}
        </>
      )}

      {cantidad > 0 && (
        <Link href="/carrito" className="fixed inset-x-4 bottom-4 z-30 mx-auto flex max-w-md items-center justify-between rounded-2xl bg-slate-900 px-5 py-4 text-white shadow-2xl md:hidden">
          <span className="font-semibold">Ver carrito · {cantidad} libro{cantidad === 1 ? "" : "s"}</span>
          <span className="font-bold">{precio(total)}</span>
        </Link>
      )}
    </div>
  );
}
