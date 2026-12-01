import "server-only";
import { Resend } from "resend";
import type { Item } from "./tipos";

const FROM = process.env.EMAIL_FROM || "Libreria Low Cost <avisos@lowcostimpresiones.com>";
const SITIO = process.env.NEXT_PUBLIC_SITIO || "https://libros-impresioneslowcost.vercel.app";

const precio = (n: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(Number(n));
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

// Datos del local (los mismos para Librería e Impresiones)
const LOCAL = { direccion: "Alvarado 3564", horario: "Lunes a viernes de 9 a 17 hs", telefono: "+54 9 2235 02-1723", tel: "+5492235021723" };
const bloqueLocal = (color: string) => `<p style="font-size:14px;line-height:1.6;margin:16px 0 0;padding:12px 14px;background:#f8fafc;border-radius:10px;color:#334155">
<b>Dónde retirarlo:</b> ${LOCAL.direccion}<br><b>Horario:</b> ${LOCAL.horario}<br><b>Teléfono:</b> <a href="tel:${LOCAL.tel}" style="color:${color}">${LOCAL.telefono}</a></p>`;
const textoLocal = `Retiralo en ${LOCAL.direccion}, ${LOCAL.horario.toLowerCase()}. Teléfono: ${LOCAL.telefono}.`;

function plantilla(titulo: string, cuerpo: string) {
  return `<!doctype html><html lang="es"><body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#4f46e5;padding:20px 24px;color:#fff;font-size:18px;font-weight:bold">Librería Low Cost</td></tr>
<tr><td style="padding:24px"><h1 style="margin:0 0 12px;font-size:22px">${titulo}</h1>${cuerpo}</td></tr>
<tr><td style="padding:16px 24px;background:#f8fafc;color:#64748b;font-size:12px">Este email se envió automáticamente, no hace falta responderlo.<br>${LOCAL.direccion} · ${LOCAL.horario} · ${LOCAL.telefono}<br><a href="${SITIO}/mis-pedidos" style="color:#4f46e5">Ver mis pedidos</a></td></tr>
</table></td></tr></table></body></html>`;
}

function tablaItems(items: Item[], total: number) {
  const filas = items.map((i) => `<tr><td style="padding:6px 0;border-bottom:1px solid #e2e8f0">${esc(i.nombre)}</td><td align="right" style="padding:6px 0;border-bottom:1px solid #e2e8f0;white-space:nowrap">x${i.cantidad}</td></tr>`).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;margin:12px 0">${filas}
<tr><td style="padding:10px 0;font-weight:bold">Total</td><td align="right" style="padding:10px 0;font-weight:bold">${precio(total)}</td></tr></table>`;
}

type DatosPedido = { numero: number; total: number; items: Item[]; nombre: string; email: string };

export function emailListo(p: DatosPedido) {
  const nombre = esc(p.nombre.split(" ")[0] || "");
  return {
    from: FROM, to: p.email,
    subject: `Tu pedido #${p.numero} está listo para retirar`,
    html: plantilla(`¡Hola ${nombre}! Tu pedido #${p.numero} está listo`,
      `<p style="font-size:15px;line-height:1.5;margin:0 0 8px">Ya podés pasar a retirarlo por el local. Mencioná el número de pedido <b>#${p.numero}</b> al retirar.</p>${tablaItems(p.items, p.total)}<p style="font-size:14px;color:#475569;margin:0">El pago se realiza al momento de retirar.</p>${bloqueLocal("#4f46e5")}`),
    text: `¡Hola ${p.nombre}! Tu pedido #${p.numero} de Librería Low Cost ya está listo para retirar. Total: ${precio(p.total)}. ${textoLocal}`,
  };
}

export function emailConfirmacion(p: DatosPedido) {
  const nombre = esc(p.nombre.split(" ")[0] || "");
  return {
    from: FROM, to: p.email,
    subject: `Recibimos tu pedido #${p.numero}`,
    html: plantilla(`¡Gracias ${nombre}! Recibimos tu pedido #${p.numero}`,
      `<p style="font-size:15px;line-height:1.5;margin:0 0 8px">Te vamos a avisar por email cuando esté listo para retirar.</p>${tablaItems(p.items, p.total)}<p style="font-size:14px;color:#475569;margin:0">Mientras esté <b>pendiente</b> podés cancelarlo desde "Mis pedidos".</p>`),
    text: `Recibimos tu pedido #${p.numero} de Librería Low Cost. Total: ${precio(p.total)}. Te avisamos cuando esté listo.`,
  };
}

export async function enviarVarios(emails: ReturnType<typeof emailListo>[]) {
  if (!emails.length) return { enviados: 0 };
  if (!process.env.RESEND_API_KEY) { console.warn("RESEND_API_KEY no configurada"); return { enviados: 0 }; }
  let enviados = 0;
  for (let i = 0; i < emails.length; i += 100) {
    const lote = emails.slice(i, i + 100);
    const { error } = await new Resend(process.env.RESEND_API_KEY).batch.send(lote);
    if (error) console.error("Error enviando emails", error); else enviados += lote.length;
  }
  return { enviados };
}
