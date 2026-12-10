import type { Metadata } from "next";
import { JetBrains_Mono, Public_Sans } from "next/font/google";
import "./globals.css";

const publicSans = Public_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-public-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SuaraBumi — Mitigasi Bencana Geologi 3D & Presenter Berita Virtual",
  description:
    "Platform mitigasi bencana gempa bumi dan erupsi gunung api 3D interaktif dengan Geospatial Intelligence, Atmospheric Trajectory, LSTM 24 Jam, Risk-Aware Routing, dan Presenter Virtual Berbahasa Indonesia.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${publicSans.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body className="antialiased overflow-hidden">{children}</body>
    </html>
  );
}
