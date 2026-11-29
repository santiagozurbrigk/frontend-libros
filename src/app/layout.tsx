import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { Header } from "@/components/header";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Librería Low Cost", template: "%s · Librería Low Cost" },
  description: "Reservá tus libros escolares y de inglés y retiralos en el local.",
};
export const viewport: Viewport = { themeColor: "#4f46e5" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-AR" className={`${geist.variable} h-full antialiased`}>
      <body className="min-h-full bg-slate-50 font-sans text-slate-900">
        <Providers>
          <Header />
          <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 print:max-w-none print:p-0">{children}</main>
        </Providers>
      </body>
    </html>
  );
}
