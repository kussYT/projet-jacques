import {lireActeurDemo} from "@/lib/acteur-demo";
import Atelier from "./atelier";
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

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const acteur = await lireActeurDemo();
  return (
    <html lang="fr" className={`${display.variable} ${body.variable}`}>
      <body className={body.className}>
        <Navigation role={acteur.role} profil={acteur.label} />
        <main>{children}<Atelier key="atelier" /></main>
      </body>
    </html>
  );
}
