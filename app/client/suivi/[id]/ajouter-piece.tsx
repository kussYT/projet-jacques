"use client";

import { useState } from "react";
import Depot from "../../depot";
import { envoyerPiece } from "./actions";

export default function AjouterPiece({ id, categorie, libelle }: { id: string; categorie: string; libelle: string }) {
  const [retour, setRetour] = useState("");
  const [envoi, setEnvoi] = useState(false);

  return (
    <form className="ajout-piece" onSubmit={async (event) => {
      event.preventDefault();
      if (envoi) return;
      const form = new FormData(event.currentTarget);
      setRetour("");
      setEnvoi(true);
      try {
        const resultat = await envoyerPiece(id, categorie, form);
        if (resultat.erreur) setRetour(resultat.erreur);
      } catch {
        setRetour("Le fichier n’a pas pu être envoyé. Réessaie.");
      } finally {
        setEnvoi(false);
      }
    }}>
      <Depot categorie={categorie} libelle={libelle} />
      {retour && <p role="alert">{retour}</p>}
      <button className="secondary" disabled={envoi}>{envoi ? "Envoi…" : "Envoyer la pièce"}</button>
    </form>
  );
}
