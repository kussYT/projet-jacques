"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { bulletinDemo, estimation, euros } from "@/lib/estimation";
import { biens, categoriesPieces, dateParis, justificatifs, pieceCDI, situations, tailleDossier, taillePiece } from "@/lib/dossier";
import { checklistPieces, libelleMoisCourt, moisBulletinsSalaries } from "@/lib/checklist-pieces";
import { cabinetsDemo, situationsFamiliales } from "@/lib/personnes";
import { deposer } from "./actions";
import { facesIdentite } from "@/lib/identite";
import Depot from "./depot";

const BROUILLON_CLE = "jacques-demo-brouillon-v1";

const champs = [
  { id: "prix", label: "Prix du bien (€)", min: 1, max: 100000000 },
  { id: "apport", label: "Apport (€)", min: 0, max: 100000000 },
  { id: "duree", label: "Durée (années)", min: 1, max: 30 },
  { id: "taux", label: "Taux annuel — hypothèse de calcul, pas une offre (%)", min: 0, max: 30, step: 0.01 },
  { id: "revenu", label: "Revenus mensuels de l’emprunteur (€)", min: 0, max: 100000000 },
  { id: "charges", label: "Crédits en cours par mois (€)", min: 0, max: 100000000 },
] as const;

type Brouillon = {
  nom: string;
  nomEmprunteur: string;
  nomCoemprunteur: string;
  valeurs: Record<(typeof champs)[number]["id"], number>;
  situation: string;
  situationCo: string;
  debut: string;
  debutCo: string;
  coemprunteur: boolean;
  revenuCoemprunteur: number;
  situationFamiliale: string;
  cabinet: string;
};

const defauts: Brouillon = {
  nom: "Camille Martin & Jordan Leroy",
  nomEmprunteur: "Camille Martin",
  nomCoemprunteur: "Jordan Leroy",
  valeurs: { prix: 170000, apport: 25000, duree: 25, taux: 3.5, revenu: 2400, charges: 0 },
  situation: "salarie",
  situationCo: "salarie",
  debut: "",
  debutCo: "",
  coemprunteur: false,
  revenuCoemprunteur: 0,
  situationFamiliale: "concubinage",
  cabinet: "cabinet-fictif-nord",
};

function sauverBrouillon(data: Brouillon) {
  try {
    localStorage.setItem(BROUILLON_CLE, JSON.stringify(data));
  } catch {
    /* quota */
  }
}

function chargerBrouillon(): Brouillon | null {
  try {
    const brut = localStorage.getItem(BROUILLON_CLE);
    if (!brut) return null;
    return { ...defauts, ...JSON.parse(brut) as Brouillon };
  } catch {
    return null;
  }
}

export default function Formulaire() {
  const router = useRouter();
  const [valeurs, setValeurs] = useState(defauts.valeurs);
  const [situation, setSituation] = useState(defauts.situation);
  const [situationCo, setSituationCo] = useState(defauts.situationCo);
  const [debut, setDebut] = useState(defauts.debut);
  const [debutCo, setDebutCo] = useState(defauts.debutCo);
  const [coemprunteur, setCoemprunteur] = useState(defauts.coemprunteur);
  const [revenuCoemprunteur, setRevenuCoemprunteur] = useState(defauts.revenuCoemprunteur);
  const [situationFamiliale, setSituationFamiliale] = useState(defauts.situationFamiliale);
  const [cabinet, setCabinet] = useState(defauts.cabinet);
  const [nom, setNom] = useState(defauts.nom);
  const [nomEmprunteur, setNomEmprunteur] = useState(defauts.nomEmprunteur);
  const [nomCoemprunteur, setNomCoemprunteur] = useState(defauts.nomCoemprunteur);
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [brouillonMsg, setBrouillonMsg] = useState("");
  const resultat = estimation(valeurs.prix, valeurs.apport, valeurs.duree || 1, valeurs.taux, valeurs.revenu + (coemprunteur ? revenuCoemprunteur : 0), valeurs.charges);

  const reference = dateParis();
  const requise = situation === "cdi" ? pieceCDI(debut) : null;
  const requiseCo = coemprunteur && situationCo === "cdi" ? pieceCDI(debutCo, true) : null;
  const requises = [requise, requiseCo].filter(Boolean) as string[];
  const moisSalaries = moisBulletinsSalaries(reference);
  const checklist = checklistPieces([
    { role: "emprunteur", situation, debutCdi: debut || null, credits: valeurs.charges > 0 ? 1 : 0 },
    ...(coemprunteur ? [{ role: "coemprunteur" as const, situation: situationCo, debutCdi: debutCo || null }] : []),
  ], reference, { avisCommun: coemprunteur });

  const persister = (patch: Partial<Brouillon> = {}) => {
    sauverBrouillon({
      nom, nomEmprunteur, nomCoemprunteur, valeurs, situation, situationCo, debut, debutCo,
      coemprunteur, revenuCoemprunteur, situationFamiliale, cabinet, ...patch,
    });
  };

  const reprendreBrouillon = () => {
    const data = chargerBrouillon();
    if (!data) {
      setBrouillonMsg("Aucun brouillon local trouvé.");
      return;
    }
    setNom(data.nom);
    setNomEmprunteur(data.nomEmprunteur);
    setNomCoemprunteur(data.nomCoemprunteur);
    setValeurs(data.valeurs);
    setSituation(data.situation);
    setSituationCo(data.situationCo);
    setDebut(data.debut);
    setDebutCo(data.debutCo);
    setCoemprunteur(data.coemprunteur);
    setRevenuCoemprunteur(data.revenuCoemprunteur);
    setSituationFamiliale(data.situationFamiliale);
    setCabinet(data.cabinet);
    setBrouillonMsg("Brouillon local repris (reprise après coupure).");
  };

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
        const resultatDepot = await deposer(form);
        if (resultatDepot.erreur) {
          setErreur(resultatDepot.erreur);
        } else {
          localStorage.removeItem(BROUILLON_CLE);
          router.push(`/client/suivi/${resultatDepot.id}`);
          return;
        }
      } catch {
        setErreur("Le dossier n’a pas pu être envoyé. Vérifie les champs et la pièce jointe, puis réessaie.");
      }
      setEnvoi(false);
    }} className="client-grid">
      <section className="projet">
        <h2>Projet et situation</h2>
        <p className="muted">Les champs sont enregistrés localement à chaque saisie. Après une coupure réseau, utilisez « Reprendre le brouillon ».</p>
        <button type="button" className="secondary" onClick={reprendreBrouillon}>Reprendre le brouillon</button>
        {brouillonMsg && <p className="muted" role="status">{brouillonMsg}</p>}
        <label>Nom du dossier fictif<input name="nom" value={nom} onChange={(e) => { setNom(e.target.value); persister({ nom: e.target.value }); }} maxLength={100} required /></label>
        <div className="champs">
          <label>Prénom et nom de l’emprunteur
            <input name="nomEmprunteur" value={nomEmprunteur} onChange={(e) => { setNomEmprunteur(e.target.value); persister({ nomEmprunteur: e.target.value }); }} maxLength={100} required />
          </label>
          <label>Situation familiale
            <select name="situationFamiliale" value={situationFamiliale} onChange={(e) => { setSituationFamiliale(e.target.value); persister({ situationFamiliale: e.target.value }); }}>
              {Object.entries(situationsFamiliales).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label>Cabinet destinataire (démo)
            <select name="cabinetDestinataire" value={cabinet} onChange={(e) => { setCabinet(e.target.value); persister({ cabinet: e.target.value }); }} required>
              {Object.entries(cabinetsDemo).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label>Type de bien<select name="typeBien">
            {Object.entries(biens).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select></label>
          <label>Situation professionnelle de l’emprunteur<select name="situation" value={situation} onChange={(event) => { setSituation(event.target.value); persister({ situation: event.target.value }); }}>
            {Object.entries(situations).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select></label>
          {situation === "cdi" && <label>Début du CDI de l’emprunteur
            <input name="debutCDI" type="date" min="1900-01-01" max={dateParis()} value={debut} onChange={(event) => { setDebut(event.target.value); persister({ debut: event.target.value }); }} required />
          </label>}
          {champs.map((champ) => <label key={champ.id}>{champ.label}
            <input name={champ.id} type="number" min={champ.min} max={champ.id === "apport" ? valeurs.prix : champ.max} step={"step" in champ ? champ.step : 1}
              value={valeurs[champ.id]} onChange={(event) => {
                const next = { ...valeurs, [champ.id]: Number(event.target.value) };
                setValeurs(next);
                persister({ valeurs: next });
              }} required />
          </label>)}
        </div>
        <label className="check"><input name="coemprunteur" type="checkbox" checked={coemprunteur}
          onChange={(event) => { setCoemprunteur(event.target.checked); persister({ coemprunteur: event.target.checked }); }} /> Ajouter un co-emprunteur</label>
        {coemprunteur && <div className="champs">
          <label>Prénom et nom du co-emprunteur
            <input name="nomCoemprunteur" value={nomCoemprunteur} onChange={(e) => { setNomCoemprunteur(e.target.value); persister({ nomCoemprunteur: e.target.value }); }} maxLength={100} required />
          </label>
          <label>Situation du co-emprunteur<select name="situationCoemprunteur" value={situationCo} onChange={(event) => { setSituationCo(event.target.value); persister({ situationCo: event.target.value }); }}>
            {Object.entries(situations).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select></label>
          {situationCo === "cdi" && <label>Début du CDI du co-emprunteur
            <input name="debutCDICo" type="date" min="1900-01-01" max={dateParis()} value={debutCo} onChange={(event) => { setDebutCo(event.target.value); persister({ debutCo: event.target.value }); }} required />
          </label>}
          <label>Revenus mensuels du co-emprunteur (€)<input name="revenuCoemprunteur" type="number" min={0} max={100000000}
            value={revenuCoemprunteur} onChange={(event) => { setRevenuCoemprunteur(event.target.valueAsNumber || 0); persister({ revenuCoemprunteur: event.target.valueAsNumber || 0 }); }} required /></label>
        </div>}
      </section>
      <section className="estimation">
        <h2>Estimation indicative</h2>
        <p className="muted">Le taux saisi est une <strong>hypothèse de calcul</strong>, jamais une offre bancaire. Recalcul immédiat à la modification (JACQ-40).</p>
        <dl className="mesures">
          <div><dt>Mensualité estimée</dt><dd>{euros.format(resultat.mensualite)}</dd></div>
          <div><dt>Endettement</dt><dd>{resultat.endettement.toFixed(1)} %</dd></div>
          <div><dt>Reste à vivre</dt><dd>{euros.format(resultat.reste)}</dd></div>
          <div><dt>Capacité d’emprunt (capital estimé)</dt><dd>{euros.format(resultat.capacite)}</dd></div>
        </dl>
        <p className="muted">Hypothèses de démo. Assurance à 0,30 %, taux d’effort de 35 % pour la capacité. Frais d’acquisition / garantie : versionnés côté courtier (JACQ-41).</p>
        <h3>Bulletins demandés (hypothèse H-déc)</h3>
        <p className="muted">Décembre N−1 + trois derniers mois, dédupliqués — non validé par Jacques.</p>
        <ul className="checklist-mois">
          {moisSalaries.map((mois) => <li key={mois}>{libelleMoisCourt(mois)}</li>)}
        </ul>
        <h3>Checklist pièces</h3>
        <ul className="checklist-pieces">
          {checklist.slice(0, 12).map((slot) => (
            <li key={slot.cle}><strong>{slot.libelle}</strong></li>
          ))}
          {checklist.length > 12 && <li className="muted">+ {checklist.length - 12} autre(s) emplacement(s)</li>}
        </ul>
      </section>
      <section className="justificatifs">
        <h2>Justificatifs fictifs</h2>
        <label className="check"><input name="bulletin" type="checkbox" defaultChecked /> Joindre le bulletin de démonstration ({euros.format(bulletinDemo.revenu)} nets)</label>
        <p className="muted">PDF, JPEG ou PNG, jusqu’à 10 Mo par pièce et 25 Mo pour l’envoi initial. Photos : rotation EXIF respectée ; flou/sombre signalé sans relance auto.</p>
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
