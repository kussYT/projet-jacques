import Navigation from "./navigation";
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Projet Jacques",
  description: "Démo privée de pré-étude de crédit immobilier",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body>
        <Navigation />
        <p className="avis-demo">Démo privée · utilisez uniquement des dossiers et justificatifs fictifs.</p>
        <main>{children}</main>
      </body>
    </html>
  );
}
