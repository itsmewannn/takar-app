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
    icon: "/assets/takar-logo.png",
    apple: "/assets/takar-logo.png",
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
      <body className="min-h-dvh font-sans text-ink antialiased">
        <ThemeProvider>
          <AppShell>{children}</AppShell>
        </ThemeProvider>
      </body>
    </html>
  );
}
