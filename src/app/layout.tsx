import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tiket EXO-KASE Fancon Tour SILENT CITY in JAKARTA",
  description:
    "Pesan tiket EXO-KASE Fancon Tour SILENT CITY in JAKARTA — 30 Januari 2027, Beach City International Stadium. Pilih kategori, bayar QRIS, verifikasi via WhatsApp.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" data-scroll-behavior="smooth">
      <body className="flex min-h-screen flex-col">{children}</body>
    </html>
  );
}
