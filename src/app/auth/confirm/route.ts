import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabaseServidor } from "@/lib/supabase/server";

// Destino de los links de los emails (recuperar contraseña y confirmar cuenta).
export async function GET(request: NextRequest) {
  const { origin } = request.nextUrl;
  let searchParams = request.nextUrl.searchParams;
  // Si la plantilla del email armó el link con "?" de más (…?next=/x?token_hash=…), se rearma.
  const anidado = searchParams.get("next")?.split("?")[1];
  if (!searchParams.get("token_hash") && anidado) searchParams = new URLSearchParams(anidado);
  const next = searchParams.get("next")?.startsWith("/") ? searchParams.get("next")! : "/";
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");
  const supabase = await supabaseServidor();

  let ok = false;
  if (tokenHash && type) ok = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;
  else if (code) ok = !(await supabase.auth.exchangeCodeForSession(code)).error;

  const destino = ok ? (type === "recovery" ? "/restablecer" : next) : next === "/restablecer" || type === "recovery" ? "/restablecer" : "/ingresar";
  return NextResponse.redirect(new URL(destino, origin));
}
