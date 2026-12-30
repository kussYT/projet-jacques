"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function Navigation() {
  const chemin = usePathname();

  return (
    <header className="top">
      <nav aria-label="Navigation principale">
        <Link className="brand" href="/">
          <span className="brand-symbol" aria-hidden="true">J</span>
          Projet Jacques
        </Link>
        <div className="nav-links">
          <Link href="/client" aria-current={chemin.startsWith("/client") ? "page" : undefined}>Client</Link>
          <Link href="/courtier" aria-current={chemin.startsWith("/courtier") ? "page" : undefined}>Courtier</Link>
          <Link href="/calculatrices" target="_blank" rel="noopener" aria-current={chemin === "/calculatrices" ? "page" : undefined}>Calculatrices ↗</Link>
          <Link href="/cabinet" aria-current={chemin.startsWith("/cabinet") ? "page" : undefined}>Cabinet</Link>
          <Link href="/agence" aria-current={chemin.startsWith("/agence") ? "page" : undefined}>Agence</Link>
          <Link href="/demo-acteur" aria-current={chemin.startsWith("/demo-acteur") ? "page" : undefined}>Acteur démo</Link>
        </div>
      </nav>
    </header>
  );
}
