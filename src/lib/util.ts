import type { Estado } from "./tipos";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;

export const precio = (n: number) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(Number(n));

const TZ = "America/Argentina/Buenos_Aires";
export const fecha = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleDateString("es-AR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" }) : "-";
export const fechaHora = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleString("es-AR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "-";
export const hoyAR = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });
export const sumarDias = (iso: string, dias: number) => {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + dias);
  return d.toISOString().slice(0, 10);
};

export const imagenLibro = (path: string | null) =>
  path ? `${SUPABASE_URL}/storage/v1/object/public/libros-imagenes/${path}` : null;

export const ESTADOS: Record<Estado, { texto: string; clase: string }> = {
  pendiente: { texto: "Pendiente", clase: "bg-amber-100 text-amber-800 ring-amber-200" },
  en_proceso: { texto: "En proceso", clase: "bg-sky-100 text-sky-800 ring-sky-200" },
  listo: { texto: "Listo para retirar", clase: "bg-emerald-100 text-emerald-800 ring-emerald-200" },
  entregado: { texto: "Entregado", clase: "bg-slate-100 text-slate-700 ring-slate-200" },
  cancelado: { texto: "Cancelado", clase: "bg-rose-100 text-rose-700 ring-rose-200" },
};

// Teléfonos argentinos guardados como "2235467967" o "92233120334" -> 5492235467967
export function telefonoWhatsapp(tel: string) {
  let d = (tel || "").replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("54")) d = d.slice(2);
  if (d.startsWith("9")) d = d.slice(1);
  if (d.startsWith("0")) d = d.slice(1);
  d = d.replace(/^(\d{2,4})15(\d{6,8})$/, "$1$2"); // quita el 15 de celulares viejos
  if (d.length !== 10) return null;
  return "549" + d;
}

export function linkWhatsappListo(tel: string, nombre: string, numero: number) {
  const n = telefonoWhatsapp(tel);
  if (!n) return null;
  const texto = `Hola ${nombre.split(" ")[0] || ""}! Tu pedido #${numero} de Librería Low Cost ya está listo para retirar. ¡Te esperamos!`;
  return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`;
}

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

// Igual que public.normalizar en la base: minúsculas y sin acentos.
export const normalizar = (s: string) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
