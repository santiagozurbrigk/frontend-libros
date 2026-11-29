"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabaseNavegador } from "@/lib/supabase/client";
import type { Libro, Perfil } from "@/lib/tipos";

type Sesion = { user: User | null; perfil: Perfil | null; cargando: boolean; refrescar: () => Promise<void>; salir: () => Promise<void> };
const SesionCtx = createContext<Sesion | null>(null);

export type LineaCarrito = Pick<Libro, "id" | "nombre" | "precio" | "imagen"> & { cantidad: number };
type Carrito = {
  lineas: LineaCarrito[]; cantidad: number; total: number;
  agregar: (l: Libro) => void; cambiar: (id: number, cantidad: number) => void; quitar: (id: number) => void; vaciar: () => void;
};
const CarritoCtx = createContext<Carrito | null>(null);

const CLAVE = "carrito-libros-v2";

export function Providers({ children }: { children: React.ReactNode }) {
  const supabase = supabaseNavegador();
  const [user, setUser] = useState<User | null>(null);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [cargando, setCargando] = useState(true);

  const cargarPerfil = useCallback(async (u: User | null) => {
    setUser(u);
    if (!u) { setPerfil(null); setCargando(false); return; }
    const { data } = await supabase.from("profiles").select("id,nombre,email,telefono,colegio,rol").eq("id", u.id).single();
    setPerfil((data as Perfil) ?? null);
    setCargando(false);
  }, [supabase]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => cargarPerfil(data.user));
    const { data } = supabase.auth.onAuthStateChange((evento, s) => {
      if (evento === "SIGNED_IN" || evento === "SIGNED_OUT" || evento === "USER_UPDATED") cargarPerfil(s?.user ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, [supabase, cargarPerfil]);

  const sesion = useMemo<Sesion>(() => ({
    user, perfil, cargando,
    refrescar: async () => { const { data } = await supabase.auth.getUser(); await cargarPerfil(data.user); },
    salir: async () => { await supabase.auth.signOut(); window.location.href = "/"; },
  }), [user, perfil, cargando, supabase, cargarPerfil]);

  // ---- carrito (se guarda en el navegador) ----
  const [lineas, setLineas] = useState<LineaCarrito[]>([]);
  useEffect(() => {
    try { setLineas(JSON.parse(localStorage.getItem(CLAVE) || "[]")); } catch { /* vacío */ }
  }, []);
  const guardar = (l: LineaCarrito[]) => {
    setLineas(l);
    try { localStorage.setItem(CLAVE, JSON.stringify(l)); } catch { /* sin almacenamiento */ }
  };
  const carrito = useMemo<Carrito>(() => ({
    lineas,
    cantidad: lineas.reduce((a, l) => a + l.cantidad, 0),
    total: lineas.reduce((a, l) => a + l.cantidad * Number(l.precio), 0),
    agregar: (b) => {
      const e = lineas.find((l) => l.id === b.id);
      guardar(e ? lineas.map((l) => (l.id === b.id ? { ...l, cantidad: l.cantidad + 1 } : l))
                : [...lineas, { id: b.id, nombre: b.nombre, precio: b.precio, imagen: b.imagen, cantidad: 1 }]);
    },
    cambiar: (id, c) => guardar(c <= 0 ? lineas.filter((l) => l.id !== id) : lineas.map((l) => (l.id === id ? { ...l, cantidad: c } : l))),
    quitar: (id) => guardar(lineas.filter((l) => l.id !== id)),
    vaciar: () => guardar([]),
  }), [lineas]);

  return (
    <SesionCtx.Provider value={sesion}>
      <CarritoCtx.Provider value={carrito}>{children}</CarritoCtx.Provider>
    </SesionCtx.Provider>
  );
}

export const useSesion = () => useContext(SesionCtx)!;
export const useCarrito = () => useContext(CarritoCtx)!;
