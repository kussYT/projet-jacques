"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { bulletinDemo, estimation, euros } from "@/lib/estimation";
import { biens, categoriesPieces, dateParis, justificatifs, pieceCDI, situations, tailleDossier, taillePiece } from "@/lib/dossier";
import { deposer } from "./actions";
import { facesIdentite } from "@/lib/identite";
import Depot from "./depot";

const champs = [
  { id: "prix", label: "Prix du bien (€)", min: 1, max: 100000000 },
  { id: "apport", label: "Apport (€)", min: 0, max: 100000000 },
  { id: "duree", label: "Durée (années)", min: 1, max: 30 },
  { id: "taux", label: "Taux annuel (%)", min: 0, max: 30, step: 0.01 },
  { id: "revenu", label: "Revenus mensuels de l’emprunteur (€)", min: 0, max: 100000000 },
  { id: "charges", label: "Crédits en cours par mois (€)", min: 0, max: 100000000 },
] as const;

export default function Formulaire() {
  const router = useRouter();
  const [valeurs, setValeurs] = useState({ prix: 170000, apport: 25000, duree: 25, taux: 3.5, revenu: 2400, charges: 0 });
  const [situation, setSituation] = useState("salarie");
  const [situationCo, setSituationCo] = useState("salarie");
  const [debut, setDebut] = useState("");
  const [debutCo, setDebutCo] = useState("");
  const [coemprunteur, setCoemprunteur] = useState(false);
  const [revenuCoemprunteur, setRevenuCoemprunteur] = useState(0);
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const resultat = estimation(valeurs.prix, valeurs.apport, valeurs.duree || 1, valeurs.taux, valeurs.revenu + (coemprunteur ? revenuCoemprunteur : 0), valeurs.charges);

  const requise = situation === "cdi" ? pieceCDI(debut) : null;
  const requiseCo = coemprunteur && situationCo === "cdi" ? pieceCDI(debutCo, true) : null;
  const requises = [requise, requiseCo].filter(Boolean) as string[];

  return (
    <form onSubmit={async (event) => {
      event.preventDefault();
      if (envoi) return;
      setErreur("");
      const form = new FormData(event.currentTarget);
      const fichiers = [...Object.keys(justificatifs), ...Object.keys(facesIdentite), ...requises].map((categorie) => ({
        fichier: form.get(categorie), libelle: categoriesPieces[categorie],
      }));
      let total = 0;
      for (const { fichier, libelle } of fichiers) {
        if (!(fichier instanceof File)) continue;
        if (fichier.size > taillePiece) {
          setErreur(libelle + " — 10 Mo maximum.");
          return;
        }
        total += fichier.size;
      }
      if (total > tailleDossier) {
        setErreur("Les pièces jointes dépassent 25 Mo au total.");
        return;
      }
      setEnvoi(true);
      try {
        const resultat = await deposer(form);
        if (resultat.erreur) {
          setErreur(resultat.erreur);
        } else {
          router.push(`/client/suivi/${resultat.id}`);
          return;
        }
      } catch {
        setErreur("Le dossier n’a pas pu être envoyé. Vérifie les champs et la pièce jointe, puis réessaie.");
      }
      setEnvoi(false);
    }} className="client-grid">
      <section className="projet">
        <h2>Projet et situation</h2>
        <label>Nom du dossier fictif<input name="nom" defaultValue="Alex Martin" maxLength={100} required /></label>
        <div className="champs">
          <label>Type de bien<select name="typeBien">
            {Object.entries(biens).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select></label>
          <label>Situation professionnelle de l’emprunteur<select name="situation" value={situation} onChange={(event) => setSituation(event.target.value)}>
            {Object.entries(situations).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select></label>
          {situation === "cdi" && <label>Début du CDI de l’emprunteur
            <input name="debutCDI" type="date" min="1900-01-01" max={dateParis()} value={debut} onChange={(event) => setDebut(event.target.value)} required />
          </label>}
          {champs.map((champ) => <label key={champ.id}>{champ.label}
            <input name={champ.id} type="number" min={champ.min} max={champ.id === "apport" ? valeurs.prix : champ.max} step={"step" in champ ? champ.step : 1}
              defaultValue={valeurs[champ.id]} onChange={(event) => setValeurs({ ...valeurs, [champ.id]: Number(event.target.value) })} required />
          </label>)}
        </div>
        <label className="check"><input name="coemprunteur" type="checkbox" checked={coemprunteur}
          onChange={(event) => setCoemprunteur(event.target.checked)} /> Ajouter un co-emprunteur</label>
        {coemprunteur && <div className="champs">
          <label>Situation du co-emprunteur<select name="situationCoemprunteur" value={situationCo} onChange={(event) => setSituationCo(event.target.value)}>
            {Object.entries(situations).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select></label>
          {situationCo === "cdi" && <label>Début du CDI du co-emprunteur
            <input name="debutCDICo" type="date" min="1900-01-01" max={dateParis()} value={debutCo} onChange={(event) => setDebutCo(event.target.value)} required />
          </label>}
          <label>Revenus mensuels du co-emprunteur (€)<input name="revenuCoemprunteur" type="number" min={0} max={100000000}
            value={revenuCoemprunteur} onChange={(event) => setRevenuCoemprunteur(event.target.valueAsNumber || 0)} required /></label>
        </div>}
      </section>
      <section className="estimation">
        <h2>Estimation indicative</h2>
        <dl className="mesures">
          <div><dt>Mensualité estimée</dt><dd>{euros.format(resultat.mensualite)}</dd></div>
          <div><dt>Endettement</dt><dd>{resultat.endettement.toFixed(1)} %</dd></div>
          <div><dt>Reste à vivre</dt><dd>{euros.format(resultat.reste)}</dd></div>
          <div><dt>Capacité d’emprunt</dt><dd>{euros.format(resultat.capacite)}</dd></div>
        </dl>
        <p className="muted">Hypothèses de démo. Assurance à 0,30 %, taux d’effort de 35 % pour la capacité, hors frais d’acquisition.</p>
      </section>
      <section className="justificatifs">
        <h2>Justificatifs fictifs</h2>
        <label className="check"><input name="bulletin" type="checkbox" defaultChecked /> Joindre le bulletin de démonstration ({euros.format(bulletinDemo.revenu)} nets)</label>
        <p className="muted">PDF, JPEG ou PNG, jusqu’à 10 Mo par pièce et 25 Mo pour l’envoi initial.</p>
        <h3>Carte d’identité</h3>
        <p className="muted">Ajoute une photo du recto et du verso en JPEG ou PNG. Tu peux les compléter après l’envoi.</p>
        <div className="depots">
          {Object.entries(facesIdentite).map(([categorie, libelle]) => <Depot key={categorie} categorie={categorie} libelle={libelle} />)}
        </div>
        {requises.length > 0 && <>
          <h3>Pièces requises selon le CDI</h3>
          <p className="muted">Tu peux envoyer ton dossier incomplet et ajouter ces pièces depuis le suivi.</p>
          <div className="depots">
            {requises.map((categorie) => <Depot key={categorie} categorie={categorie} libelle={categoriesPieces[categorie]} />)}
          </div>
        </>}
        <h3>Autres justificatifs</h3>
        <div className="depots">
          {Object.entries(justificatifs).filter(([categorie]) => categorie !== "identite").map(([categorie, libelle]) => (
            <Depot key={categorie} categorie={categorie} libelle={libelle} />
          ))}
        </div>
        <label className="check"><input name="confirmation" type="checkbox" required /> Je confirme que ce dossier contient uniquement des données fictives.</label>
        {erreur && <p role="alert">{erreur}</p>}
        <button className="submit" disabled={envoi}>{envoi ? "Envoi en cours…" : "Envoyer le dossier"}</button>
      </section>
    </form>
  );
}
