"use client";

import { useState } from "react";
import { analyserLot } from "./analyse-action";
import { tailleDossier } from "@/lib/dossier";
import { maxPagesLot } from "@/lib/lecture-dossier";
import { rolesPersonne } from "@/lib/personnes";

const slots: { name: string; label: string }[] = [
  { name: "carte", label: "Pièce d’identité" },
  { name: "bulletins", label: "Bulletins de salaire" },
  { name: "fiscal", label: "Justificatif fiscal" },
  { name: "bail", label: "Bail / quittance de loyer" },
  { name: "compromis", label: "Compromis de vente" },
  { name: "caf", label: "Attestation CAF" },
  { name: "livret", label: "Livret de famille" },
  { name: "cadastre", label: "Extrait cadastral" },
  { name: "plan", label: "Plan / RDC" },
  { name: "facture", label: "Facture / justificatif de domicile" },
  { name: "releve", label: "Relevé bancaire" },
  { name: "tableau", label: "Tableau d’amortissement" },
  { name: "offre", label: "Offre de prêt" },
];

export default function FormulaireAnalyse({
  id, nom, annee, nomCoemprunteur,
}: {
  id: string;
  nom?: string;
  annee?: number;
  nomCoemprunteur?: string | null;
}) {
  const [message, setMessage] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [role, setRole] = useState<"emprunteur" | "coemprunteur" | "commun">("emprunteur");

  return <form className="lot-form" onSubmit={async (event) => {
    event.preventDefault();
    if (envoi) return;
    const element = event.currentTarget;
    const form = new FormData(element);
    const total = [...form.values()].reduce((somme, valeur) => somme + (valeur instanceof File ? valeur.size : 0), 0);
    if (total > tailleDossier) {
      setMessage("Limite de 25 Mo par envoi. Répartis les pièces en plusieurs envois.");
      return;
    }
    setMessage("");
    setEnvoi(true);
    try {
      const resultat = await analyserLot(id, form);
      if (resultat.erreur) setMessage(resultat.erreur);
      else {
        for (const champ of element.querySelectorAll<HTMLInputElement>('input[type="file"]')) champ.value = "";
        setMessage("Analyse terminée. Les résultats sont disponibles ci-dessous. Aucune relance OCR automatique.");
      }
    } catch {
      setMessage("L’analyse n’a pas abouti. Réessaie avec un lot plus petit.");
    } finally {
      setEnvoi(false);
    }
  }}>
    <div className="champs">
      <label>Personne concernée
        <select name="personneRole" value={role} onChange={(event) => setRole(event.target.value as "emprunteur" | "coemprunteur" | "commun")}>
          <option value="commun">Pièces communes</option>
          <option value="emprunteur">{rolesPersonne.emprunteur}</option>
          {nomCoemprunteur !== undefined && <option value="coemprunteur">{rolesPersonne.coemprunteur}</option>}
        </select>
      </label>
      <label>Nom et prénoms
        <input
          name="titulaire"
          maxLength={100}
          defaultValue={role === "coemprunteur" ? (nomCoemprunteur ?? "") : nom}
          key={role}
          required
        />
      </label>
      <label>Année de référence<input name="annee" type="number" min={2000} max={2100}
        defaultValue={annee ?? new Date().getFullYear() - 1} readOnly={!!annee} required /></label>
      {slots.map(({ name, label }) => (
        <label key={name}>{label}<input name={name} type="file" multiple accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" /></label>
      ))}
    </div>
    <p className="muted">
      Sans nouveau fichier, l’analyse reprend les pièces déjà déposées pour la personne sélectionnée. Données fictives. Formats acceptés : PDF, JPEG ou PNG.
      Jusqu’à {maxPagesLot} pages lisibles et 25 Mo par envoi. Un corpus plus long doit être découpé par type.
      Un même fichier n’est pas déposé deux fois. Champ illisible ou fichier « non lisible automatiquement » = à traiter à la main, jamais inventé.
      Photo floue : conservée et signalée au courtier — aucune relance OCR automatique ni notification client.
    </p>
    <button disabled={envoi}>{envoi ? "Analyse en cours…" : "Déposer et analyser les documents"}</button>
    <p aria-live="polite">{message}</p>
  </form>;
}
