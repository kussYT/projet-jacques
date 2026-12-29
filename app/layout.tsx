import Navigation from "./navigation";
import type { Metadata } from "next";
import { Fraunces, Source_Sans_3 } from "next/font/google";
import "./globals.css";

const display = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const body = Source_Sans_3({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Projet Jacques",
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
