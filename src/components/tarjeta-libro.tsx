"use client";

import { useState } from "react";
import type { Libro } from "@/lib/tipos";
import { cx, imagenLibro, precio } from "@/lib/util";
import { useCarrito } from "./providers";
import { IconoCheck, IconoLibro, IconoMas } from "./iconos";

export function TarjetaLibro({ libro }: { libro: Libro }) {
  const { agregar, lineas } = useCarrito();
  const [recien, setRecien] = useState(false);
  const enCarrito = lineas.find((l) => l.id === libro.id)?.cantidad ?? 0;
  const img = imagenLibro(libro.imagen);
  const detalle = libro.descripcion.split(/\r?\n/).filter(Boolean);

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200 transition hover:shadow-md hover:ring-slate-300">
      <div className="relative aspect-[3/4] bg-slate-100">
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={img} alt={libro.nombre} loading="lazy" className="size-full object-cover" />
        ) : (
          <div className="grid size-full place-items-center text-slate-300"><IconoLibro className="size-12" /></div>
        )}
        <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-slate-700 shadow-sm">
          {libro.categoria === "ingles" ? "Inglés" : "Escolar"}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900">{libro.nombre}</h3>
        {detalle.length > 0 && <p className="line-clamp-2 text-xs text-slate-500">{detalle.join(" · ")}</p>}
        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          <span className="text-base font-bold text-slate-900">{precio(libro.precio)}</span>
          <button
            onClick={() => { agregar(libro); setRecien(true); setTimeout(() => setRecien(false), 1200); }}
            aria-label={`Agregar ${libro.nombre} al carrito`}
            className={cx(
              "inline-flex h-9 items-center gap-1 rounded-xl px-3 text-sm font-semibold transition active:scale-95",
              recien ? "bg-emerald-600 text-white" : "bg-indigo-600 text-white hover:bg-indigo-700",
            )}
          >
            {recien ? <IconoCheck className="size-4" /> : <IconoMas className="size-4" />}
            {recien ? "Listo" : enCarrito ? `Otro (${enCarrito})` : "Agregar"}
          </button>
        </div>
      </div>
    </article>
  );
}
