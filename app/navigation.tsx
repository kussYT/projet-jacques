"use client";

import {useState} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function Navigation() {
  const chemin = usePathname();

  const [retour, definir] = useState("");
  const outils = chemin.startsWith("/calculatrices");
  return (
    <header className="top">
      <nav aria-label="Navigation principale">
        <Link className="brand" href="/">
          <svg aria-hidden="true" width="32" height="32" viewBox="0 0 32 32" fill="#40dfb0">
            <path d="M4 3h26l-6 7H4zm0 10h19l-6 7H4zm0 10h26l-6 7H4z"/>
          </svg>
          Épure
        </Link>
        <div className="nav-links">
          <Link href="/client" aria-current={chemin.startsWith("/client") ? "page" : undefined}><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"><path d="M3 21v-2a7 5 0 0 1 14 0v2M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0"/></svg>Client</Link>
          <Link href="/courtier" aria-current={chemin.startsWith("/courtier") ? "page" : undefined}><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"><path d="M2 5h8l2 3h10v12H2zM2 11h20"/></svg>Courtier</Link>
          <Link href="/calculatrices" onClick={()=>{
            if (!outils) definir(chemin === "/courtier" || chemin.startsWith("/client") ? location.pathname + location.search + location.hash : "");
          }} aria-current={chemin.startsWith("/calculatrices") ? "page" : undefined}><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"><path d="M5 2h14v20H5zM8 7h8M8 12h2m4 0h2M8 17h2m4 0h2"/></svg>Calculatrices</Link>
          <Link href="/cabinet" aria-current={chemin.startsWith("/cabinet") ? "page" : undefined}><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"><path d="M4 22V3h16v19zM8 8h2m4 0h2M8 13h2m4 0h2M10 22v-4h4v4"/></svg>Cabinet</Link>
          <Link href="/agence" aria-current={chemin.startsWith("/agence") ? "page" : undefined}><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"><path d="M2 11L12 3l10 8M5 9v12h14V9"/></svg>Agence</Link>
          <Link href="/demo-acteur" aria-current={chemin.startsWith("/demo-acteur") ? "page" : undefined}><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"><path d="M3 7h18M3 17h18M7 4v6M17 14v6"/></svg>Acteur démo</Link>
        </div>
      {outils && retour && <Link className="retour-projet" href={retour}>← Retour au dossier</Link>}
      </nav>
    </header>
  );
}
