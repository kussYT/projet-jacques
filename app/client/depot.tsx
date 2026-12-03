"use client";

import { estFaceIdentite } from "@/lib/identite";
import { useRef, useState } from "react";

export default function Depot({ categorie, libelle }: { categorie: string; libelle: string }) {
  const fichier = useRef<HTMLInputElement>(null);
  const [nom, setNom] = useState("");

  return (
    <div className="depot" data-filled={!!nom}>
      <input ref={fichier} className="sr-only" id={`piece-${categorie}`} name={categorie}
        type="file" accept={estFaceIdentite(categorie) ? "image/jpeg,image/png" : "application/pdf,image/jpeg,image/png"}
        onChange={(event) => setNom(event.target.files?.[0]?.name ?? "")} />
      <label htmlFor={`piece-${categorie}`} className="depot-zone">
        <span className="depot-icon" aria-hidden="true">{nom ? "✓" : "↑"}</span>
        <span className="depot-text">
          <strong>{libelle}</strong>
          <small aria-live="polite" title={nom}>{nom || "Ajouter un fichier"}</small>
        </span>
      </label>
      {nom && <button className="remove-file" type="button" aria-label={`Retirer le fichier : ${libelle}`}
        onClick={() => {
          if (fichier.current) {
            fichier.current.value = "";
            fichier.current.focus();
          }
          setNom("");
        }}>×</button>}
    </div>
  );
}
