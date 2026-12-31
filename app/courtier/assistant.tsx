"use client";
import Icone from "../icones";
import { useState } from "react";
import { rubriques, type Rubrique } from "@/lib/questions-dossier";
import { orienter } from "./orienter";

type Entree = {texte:string; lien?:string};
export default function Assistant({dossier, index}: {dossier:string; index:Record<Rubrique, Entree[]>}) {
  const [choix, choisir] = useState("");
  const [ia, mode] = useState(false);
  const [attente, patienter] = useState(false);
  return <div className="assistant" id="assistant">
    <form onSubmit={async e => {
      e.preventDefault();
      const question = String(new FormData(e.currentTarget).get("question"));
      patienter(true);
      choisir("");
      try { const retour = await orienter(dossier,question); mode(retour.ia); choisir(retour.choix); }
      catch { choisir("erreur"); }
      finally { patienter(false); }
    }}>
      <label><span className="hors-ecran">Interroger le dossier</span><input name="question" list="idees" disabled={attente} onChange={()=>choisir("")} maxLength={300} required placeholder="Interroger le dossier" /></label>
      <button aria-label="Rechercher" disabled={attente}>{attente ? "…" : <Icone nom="envoi"/>}</button>
    </form>
    <datalist id="idees">
      {["Quels sont les salaires ?", "Quelles pièces manquent ?", "Quels crédits en cours ?", "Quelles anomalies ?"].map(q=><option key={q} value={q}/>)}
    </datalist>
    <small>Salaires · crédits · opérations · justificatifs · alertes</small>
    <div aria-live="polite">
      {choix === "decision" && <p>La décision de financement ne relève pas de cet assistant. Consultez les justificatifs avec le courtier.</p>}
      {choix === "aide" && <p>Posez une question sur les pièces manquantes, les opérations ou les contrôles.</p>}
      {choix === "erreur" && <p>Recherche indisponible. Rechargez le dossier.</p>}
      {Object.hasOwn(rubriques,choix) && <><strong>{rubriques[choix as Rubrique]}</strong>
        <p>{ia ? "Classement par IA locale" : "Recherche par mots-clés"} · Résultats du dossier uniquement.</p>
        {!index[choix as Rubrique].length && <p>Aucune donnée indexée pour cette rubrique. Une vérification manuelle reste nécessaire.</p>}
        <ul>{index[choix as Rubrique].map((e,i) => <li key={i}>{e.lien ? <a href={e.lien}>{e.texte}</a> : e.texte}</li>)}</ul></>}
    </div>
  </div>;
}
