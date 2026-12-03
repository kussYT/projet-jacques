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
        </div>
      </nav>
    </header>
  );
}
