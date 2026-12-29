import type { Metadata, Viewport } from "next";
import { Anek_Devanagari, Exo_2 } from "next/font/google";
import "./globals.css";
import { SITE } from "@/lib/site";
import { ServiceWorker } from "@/components/service-worker";

const anek = Anek_Devanagari({ variable: "--font-anek", subsets: ["latin", "devanagari"], display: "swap" });
const exo = Exo_2({ variable: "--font-exo", subsets: ["latin"], style: ["italic"], display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  openGraph: { type: "website", siteName: "Blifark AI", title: "Blifark AI: Lost items. Found intelligently.", description: "Ask where your keys are. See the photo, the spot and the way there.", url: "/" },
  twitter: { card: "summary_large_image" },
  title: { default: "Blifark AI", template: "%s | Blifark AI" },
  description: "Lost items, found intelligently. Ask by voice in Hindi, English or Hinglish and see where your things were last seen.",
  icons: { icon: [{ url: "/brand/favicon.svg", type: "image/svg+xml" }], apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Blifark AI", statusBarStyle: "black-translucent" },
};
export const viewport: Viewport = { themeColor: "#03040f", width: "device-width", initialScale: 1, viewportFit: "cover" };

const theme = `try{var t=localStorage.getItem("theme");if(t==="light"||(!t&&matchMedia("(prefers-color-scheme: light)").matches))document.documentElement.dataset.theme="light"}catch(e){}`;
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${anek.variable} ${exo.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: theme }} /></head>
      <body>{children}<ServiceWorker /></body>
    </html>
  );
}
