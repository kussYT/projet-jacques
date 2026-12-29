"use client";
import { useState } from "react";
import { orienter } from "./orienter";

type Entree = {texte:string; lien?:string};
export default function Assistant({dossier, index}: {dossier:string; index:Record<string, Entree[]>}) {
  const [choix, choisir] = useState("");
  const [attente, patienter] = useState(false);
  return <div className="assistant">
    <form onSubmit={async e => {
      e.preventDefault();
      const question = String(new FormData(e.currentTarget).get("question"));
      patienter(true);
      try { choisir(await orienter(dossier,question)); }
      catch { choisir("erreur"); }
      finally { patienter(false); }
    }}>
      <label>Interroger le dossier<input name="question" maxLength={300} required placeholder="Quelles pièces manquent ?" /></label>
      <button disabled={attente}>{attente ? "Recherche…" : "Rechercher"}</button>
    </form>
    <div aria-live="polite">
      {choix === "aide" && <p>Posez une question sur les pièces manquantes, les opérations ou les contrôles.</p>}
      {choix === "erreur" && <p>Recherche indisponible. Rechargez le dossier.</p>}
      {index[choix] && <><strong>{{pieces:"Pièces manquantes",comptes:"Indices bancaires",controles:"Points à vérifier"}[choix]}</strong>
        {!index[choix].length && <p>Aucun élément repéré dans cette rubrique. Vérifier les pièces.</p>}
        <ul>{index[choix].map((e,i) => <li key={i}>{e.lien ? <a href={e.lien}>{e.texte}</a> : e.texte}</li>)}</ul></>}
    </div>
  </div>;
}
