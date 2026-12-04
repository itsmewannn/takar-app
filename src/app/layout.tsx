import type { Metadata, Viewport } from "next";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/jetbrains-mono";
import { AppShell } from "@/components/AppShell";
import { ThemeProvider } from "@/components/ThemeProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "TAKAR — Asisten Takaran Nutrisi Harian",
    template: "%s | TAKAR",
  },
  applicationName: "TAKAR",
  description:
    "Asisten takaran protein dan kalori deterministik berbasis TKPI untuk makanan rumahan dan warteg Indonesia.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: "TAKAR",
    statusBarStyle: "default",
  },
  formatDetection: {
    telephone: false,
  },
  openGraph: {
    type: "website",
    siteName: "TAKAR",
    title: "TAKAR — Asisten Takaran Nutrisi Harian",
    description:
      "Kalibrasi protein dan kalori makanan lokal Indonesia secara presisi berbasis tabel TKPI.",
    locale: "id_ID",
  },
  twitter: {
    card: "summary",
    title: "TAKAR — Asisten Takaran Nutrisi Harian",
    description:
      "Kalibrasi protein dan kalori makanan lokal Indonesia secara presisi berbasis tabel TKPI.",
  },
  icons: {
    icon: [
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#0B0B0F" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png" />
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="TAKAR" />
      </head>
      <body className="min-h-dvh font-sans text-ink antialiased">
        <ThemeProvider>
          <AppShell>{children}</AppShell>
        </ThemeProvider>
      </body>
    </html>
  );
}
