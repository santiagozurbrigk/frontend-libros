"use client";

import { useEffect, useState } from "react";
import { supabaseNavegador } from "@/lib/supabase/client";
import { useSesion } from "@/components/providers";
import { Aviso, Boton, Campo, Tarjeta } from "@/components/ui";
import { LinkTexto } from "@/components/caja-auth";

export default function Page() {
  const { perfil, refrescar } = useSesion();
  const [f, setF] = useState({ nombre: "", telefono: "", colegio: "" });
  const [estado, setEstado] = useState<"" | "guardando" | "ok" | "error">("");
  useEffect(() => { if (perfil) setF({ nombre: perfil.nombre, telefono: perfil.telefono, colegio: perfil.colegio }); }, [perfil]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setEstado("guardando");
    const { error } = await supabaseNavegador().from("profiles").update({ nombre: f.nombre.trim(), telefono: f.telefono.trim(), colegio: f.colegio.trim() }).eq("id", perfil!.id);
    setEstado(error ? "error" : "ok");
    refrescar();
  }

  if (!perfil) return null;
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-bold tracking-tight">Mi cuenta</h1>
      <Tarjeta className="p-5">
        <form onSubmit={guardar} className="space-y-4">
          {estado === "ok" && <Aviso tipo="ok">Datos guardados.</Aviso>}
          {estado === "error" && <Aviso>No se pudieron guardar los datos.</Aviso>}
          <Campo etiqueta="Email" value={perfil.email} disabled />
          <Campo etiqueta="Nombre y apellido" required value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} />
          <Campo etiqueta="Celular" type="tel" inputMode="tel" required value={f.telefono} onChange={(e) => setF({ ...f, telefono: e.target.value })} ayuda="Con característica, sin 0 ni 15." />
          <Campo etiqueta="Colegio" value={f.colegio} onChange={(e) => setF({ ...f, colegio: e.target.value })} />
          <Boton type="submit" className="w-full" cargando={estado === "guardando"}>Guardar</Boton>
        </form>
      </Tarjeta>
      <p className="text-center text-sm"><LinkTexto href="/recuperar">Cambiar contraseña</LinkTexto></p>
    </div>
  );
}
