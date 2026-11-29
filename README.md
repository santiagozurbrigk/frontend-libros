# Librería Low Cost — sistema de reservas de libros

Next.js (App Router) en Vercel + Supabase (base de datos, usuarios e imágenes) + Resend (emails).

## Desarrollo

```bash
npm install
npm run dev
```

Variables (ver `.env.local` de ejemplo abajo; en producción se cargan en Vercel):

- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `RESEND_API_KEY` (solo servidor), `EMAIL_FROM`

## Base de datos

Las migraciones están en `supabase/migrations` (en orden). `scripts/migrar_desde_mongo.py` genera el SQL para
cargar el export del sistema viejo (MongoDB); es idempotente y se vuelve a correr el día del cambio.

## Estructura

- `src/app` — tienda (catálogo, carrito, mis pedidos, cuenta, login) y `panel/` (empleado y admin).
- `src/app/api/pedidos` — cambio de estado con aviso por email y email de confirmación.
- `src/lib` — clientes de Supabase, emails, utilidades.
