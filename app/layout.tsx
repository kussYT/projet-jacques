import Navigation from "./navigation";
import type { Metadata } from "next";
import { Manrope, Inter } from "next/font/google";
import "./globals.css";
import "./epure.css";

const display = Manrope({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const body = Inter({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Épure · Projet Jacques",
  description: "Démonstration de pré-étude de crédit immobilier",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" className={`${display.variable} ${body.variable}`}>
      <body className={body.className}>
        <Navigation />
        <p className="avis-demo">Démonstration · utilisez uniquement des dossiers et justificatifs fictifs.</p>
        <main>{children}</main>
      </body>
    </html>
  );
}
