import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "@/components/ui/toaster";
import { THEME_SCRIPT } from "@/components/shell/theme-script";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const display = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
  weight: ["500", "600", "700", "800"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: {
    default: "WaselOps — De la commande à la livraison. Chaque opération sous contrôle.",
    template: "%s · WaselOps",
  },
  description:
    "WaselOps centralise vos commandes COD, confirme vos clients, suit vos livraisons et calcule votre vraie rentabilité depuis un seul tableau de bord.",
  applicationName: "WaselOps",
  keywords: ["COD", "e-commerce Maroc", "gestion commandes", "livraison", "cash on delivery"],
  openGraph: {
    type: "website",
    locale: "fr_MA",
    siteName: "WaselOps",
    title: "WaselOps — De la commande à la livraison",
    description: "La plateforme d'opérations COD pour les vendeurs marocains.",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" dir="ltr" className={`${inter.variable} ${display.variable}`} suppressHydrationWarning>
      <body className="min-h-dvh antialiased">
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
