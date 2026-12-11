import type { Metadata } from "next";
import AppProviders from "@/components/providers/AppProviders";
import "./globals.css";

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
    <html lang="id" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600;700&family=Public+Sans:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body className="antialiased overflow-hidden">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
