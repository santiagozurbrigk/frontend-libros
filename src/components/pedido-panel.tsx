"use client";

import { useState } from "react";
import type { Pedido } from "@/lib/tipos";
import { cx, fechaHora, linkWhatsappListo, precio } from "@/lib/util";
import { EstadoChip } from "./ui";
import { IconoImprimir, IconoWhatsapp } from "./iconos";
import { imprimirEtiquetas } from "@/lib/panel";

// Fila de pedido para el panel: celular visible, items desplegables y acciones rápidas.
export function FilaPedido({ p, seleccionado, onSeleccionar, extra }: {
  p: Pedido; seleccionado?: boolean; onSeleccionar?: (v: boolean) => void; extra?: React.ReactNode;
}) {
  const [abierto, setAbierto] = useState(false);
  const wa = p.cliente ? linkWhatsappListo(p.cliente.telefono, p.cliente.nombre, p.numero) : null;
  const libros = p.items.reduce((a, i) => a + i.cantidad, 0);

  return (
    <div className={cx("px-3 py-3 sm:px-4", seleccionado && "bg-indigo-50/60")}>
      <div className="flex items-start gap-3">
        {onSeleccionar && (
          <input type="checkbox" checked={!!seleccionado} onChange={(e) => onSeleccionar(e.target.checked)}
            aria-label={`Seleccionar pedido ${p.numero}`} className="mt-1 size-5 shrink-0 accent-indigo-600" />
        )}
        <button onClick={() => setAbierto(!abierto)} className="min-w-0 flex-1 text-left">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-base font-bold tabular-nums">#{p.numero}</span>
            <EstadoChip estado={p.estado} />
            <span className="text-xs text-slate-500">{fechaHora(p.created_at)}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 text-sm">
            <span className="font-medium text-slate-800">{p.cliente?.nombre || "Sin nombre"}</span>
            <span className="font-semibold tabular-nums text-slate-900">{p.cliente?.telefono || "sin celular"}</span>
            {p.cliente?.colegio && <span className="text-slate-500">{p.cliente.colegio}</span>}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">{libros} libro{libros === 1 ? "" : "s"} · {precio(p.total)} {p.notificado_at && "· avisado por email"}</p>
        </button>
        <div className="flex shrink-0 items-center gap-1">
          {wa && (p.estado === "listo") && (
            <a href={wa} target="_blank" rel="noreferrer" title="Avisar por WhatsApp" aria-label="Avisar por WhatsApp" className="grid size-9 place-items-center rounded-lg text-emerald-600 hover:bg-emerald-50"><IconoWhatsapp /></a>
          )}
          <button onClick={() => imprimirEtiquetas([p.numero])} title="Imprimir etiqueta" aria-label="Imprimir etiqueta" className="grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><IconoImprimir /></button>
          {extra}
        </div>
      </div>
      {abierto && (
        <div className="ml-0 mt-3 rounded-xl bg-slate-50 p-3 text-sm sm:ml-8">
          <ul className="space-y-1">
            {p.items.map((i) => <li key={i.id} className="flex justify-between gap-3"><span>{i.nombre}</span><span className="shrink-0 tabular-nums text-slate-500">x{i.cantidad} · {precio(i.precio_unitario * i.cantidad)}</span></li>)}
          </ul>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 border-t border-slate-200 pt-2 text-xs text-slate-500">
            <span>Email: {p.cliente?.email}</span>
            {p.listo_at && <span>Listo: {fechaHora(p.listo_at)}</span>}
            {p.entregado_at && <span>Entregado: {fechaHora(p.entregado_at)}{p.entregado_por_nombre ? ` por ${p.entregado_por_nombre}` : ""}</span>}
            {p.cancelado_at && <span>Cancelado: {fechaHora(p.cancelado_at)}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
