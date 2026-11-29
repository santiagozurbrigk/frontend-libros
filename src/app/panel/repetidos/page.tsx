"use client";

import { useEffect, useState } from "react";
import { supabaseNavegador } from "@/lib/supabase/client";
import { fechaHora, hoyAR, sumarDias } from "@/lib/util";
import { Tarjeta, Vacio } from "@/components/ui";

type Rep = { id: number; numero: number; created_at: string; repite_a: number; repite_fecha: string; user_id: string; cliente?: { nombre: string; telefono: string } };

export default function Repetidos() {
  const supabase = supabaseNavegador();
  const [filas, setFilas] = useState<Rep[] | null>(null);
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("pedidos_repetidos").select("*").gte("created_at", sumarDias(hoyAR(), -60)).order("created_at", { ascending: false }).limit(200);
      const reps = (data as Rep[]) ?? [];
      const ids = [...new Set(reps.map((r) => r.user_id))];
      const perfiles = ids.length ? ((await supabase.from("profiles").select("id,nombre,telefono").in("id", ids)).data ?? []) : [];
      const m = new Map((perfiles as { id: string; nombre: string; telefono: string }[]).map((p) => [p.id, p]));
      setFilas(reps.map((r) => ({ ...r, cliente: m.get(r.user_id) })));
    })();
  }, [supabase]);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight">Pedidos repetidos</h1>
      <p className="text-sm text-slate-600">Mismo cliente y exactamente los mismos libros con menos de 15 días de diferencia, en los últimos 60 días. Revisá si es un error antes de imprimir.</p>
      {!filas ? <div className="h-40 animate-pulse rounded-2xl bg-slate-200" /> : filas.length === 0 ? <Vacio titulo="No hay pedidos repetidos" /> : (
        <Tarjeta className="divide-y divide-slate-100">
          {filas.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm">
              <span className="font-bold tabular-nums">#{r.numero}</span>
              <span className="text-slate-500">repite al</span>
              <span className="font-bold tabular-nums">#{r.repite_a}</span>
              <span className="font-medium">{r.cliente?.nombre}</span>
              <span className="tabular-nums text-slate-600">{r.cliente?.telefono}</span>
              <span className="ml-auto text-xs text-slate-500">{fechaHora(r.repite_fecha)} → {fechaHora(r.created_at)}</span>
            </div>
          ))}
        </Tarjeta>
      )}
    </div>
  );
}
