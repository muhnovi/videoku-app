import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Cormorant_Garamond, DM_Sans } from "next/font/google";
import { Header } from "@/components/layout/header";
import "./globals.css";

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Videoku — Simpan, Belajar, Bagikan",
  description: "Perpustakaan video premium untuk pembelajaran, kreator, dan koleksi pribadi.",
  applicationName: "Videoku",
  appleWebApp: {
    capable: true,
    title: "Videoku",
    statusBarStyle: "default",
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
  icons: {
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#f4f0e8",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${dmSans.variable} ${cormorant.variable}`}>
      <body>
        <Suspense fallback={<header className="site-header" aria-hidden="true" />}>
          <Header />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
