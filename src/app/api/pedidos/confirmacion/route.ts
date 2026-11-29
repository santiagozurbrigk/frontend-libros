import { NextResponse } from "next/server";
import { supabaseServidor } from "@/lib/supabase/server";
import { emailConfirmacion, enviarVarios } from "@/lib/emails";
import type { Item } from "@/lib/tipos";

// Email de "recibimos tu pedido". Solo el dueño del pedido puede pedirlo (RLS) y solo en los primeros minutos.
export async function POST(req: Request) {
  const { id } = (await req.json()) as { id: number };
  const supabase = await supabaseServidor();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid || !Number.isInteger(id)) return NextResponse.json({ error: "Sin sesión" }, { status: 401 });
  const { data } = await supabase.from("orders")
    .select("numero,total,created_at,user_id,profiles(nombre,email),order_items(id,product_id,nombre,precio_unitario,cantidad)")
    .eq("id", id).eq("user_id", uid).single();
  const p = data as unknown as { numero: number; total: number; created_at: string; profiles: { nombre: string; email: string }; order_items: Item[] } | null;
  if (!p || Date.now() - new Date(p.created_at).getTime() > 10 * 60_000) return NextResponse.json({ ok: false });
  await enviarVarios([emailConfirmacion({ numero: p.numero, total: p.total, items: p.order_items, nombre: p.profiles.nombre, email: p.profiles.email })]);
  return NextResponse.json({ ok: true });
}
