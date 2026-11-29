"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useCarrito, useSesion } from "./providers";
import { IconoCarrito, IconoLibro, IconoMenu, IconoSalir, IconoUsuario, IconoX } from "./iconos";
import { cx } from "@/lib/util";

export function Header() {
  const { perfil, user, salir } = useSesion();
  const { cantidad } = useCarrito();
  const ruta = usePathname();
  const [abierto, setAbierto] = useState(false);
  if (ruta.startsWith("/panel/imprimir")) return null;
  const staff = perfil?.rol === "admin" || perfil?.rol === "empleado";

  const links = [
    { href: "/", texto: "Catálogo" },
    ...(user ? [{ href: "/mis-pedidos", texto: "Mis pedidos" }] : []),
    ...(staff ? [{ href: "/panel", texto: "Panel" }] : []),
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur print:hidden">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
        <Link href="/" className="flex items-center gap-2 font-bold tracking-tight text-slate-900">
          <span className="grid size-9 place-items-center rounded-xl bg-indigo-600 text-white"><IconoLibro className="size-5" /></span>
          <span className="leading-tight">Librería <span className="text-indigo-600">Low Cost</span></span>
        </Link>

        <nav className="ml-6 hidden items-center gap-1 md:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className={cx(
              "rounded-lg px-3 py-2 text-sm font-medium transition",
              (l.href === "/" ? ruta === "/" : ruta.startsWith(l.href)) ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-100",
            )}>{l.texto}</Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <Link href="/carrito" aria-label={`Carrito, ${cantidad} libros`} className="relative grid size-10 place-items-center rounded-xl text-slate-700 hover:bg-slate-100">
            <IconoCarrito className="size-6" />
            {cantidad > 0 && <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-indigo-600 px-1 text-[11px] font-bold text-white">{cantidad}</span>}
          </Link>
          {user ? (
            <div className="hidden items-center gap-1 md:flex">
              <Link href="/cuenta" className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
                <IconoUsuario /> {perfil?.nombre?.split(" ")[0] || "Mi cuenta"}
              </Link>
              <button onClick={salir} aria-label="Salir" className="grid size-10 place-items-center rounded-xl text-slate-500 hover:bg-slate-100"><IconoSalir /></button>
            </div>
          ) : (
            <Link href="/ingresar" className="hidden h-10 items-center rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 md:inline-flex">Ingresar</Link>
          )}
          <button onClick={() => setAbierto(!abierto)} aria-label="Menú" className="grid size-10 place-items-center rounded-xl text-slate-700 hover:bg-slate-100 md:hidden">
            {abierto ? <IconoX /> : <IconoMenu />}
          </button>
        </div>
      </div>
      {abierto && (
        <nav className="border-t border-slate-200 bg-white px-4 py-3 md:hidden" onClick={() => setAbierto(false)}>
          {links.map((l) => <Link key={l.href} href={l.href} className="block rounded-lg px-3 py-3 font-medium text-slate-700 hover:bg-slate-100">{l.texto}</Link>)}
          {user ? (
            <>
              <Link href="/cuenta" className="block rounded-lg px-3 py-3 font-medium text-slate-700 hover:bg-slate-100">Mi cuenta</Link>
              <button onClick={salir} className="block w-full rounded-lg px-3 py-3 text-left font-medium text-rose-700 hover:bg-rose-50">Salir</button>
            </>
          ) : (
            <Link href="/ingresar" className="mt-2 block rounded-xl bg-indigo-600 px-3 py-3 text-center font-semibold text-white">Ingresar</Link>
          )}
        </nav>
      )}
    </header>
  );
}
