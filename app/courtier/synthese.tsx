import type { RevueNet } from "@/lib/net-verifie";
import { proposerRattachement, type PretEncours } from "@/lib/prets";
import { echeancesRecurrentes } from "@/lib/lecture-credits";
import Preparer from "./preparer";
import Imprimer from "./imprimer";
import Assistant from "./assistant";
import { libelleSlot } from "@/lib/checklist-pieces";
import { controlesDossier, euroCentimes, type LotLu } from "@/lib/lecture-dossier";

function intitule(cle: string) {
  const personne = cle.startsWith("co_") ? "Co-emprunteur" : /^(joint|commun|credit)_/.test(cle) ? "Foyer" : "Emprunteur";
  const compte = cle.match(/compte_(emp|co|joint)_(\d+)_releve/);
  const contexte = compte ? " · compte " + (compte[1] === "joint" ? "joint" : compte[2]) : "";
  const avis = cle.match(/avis_(\d{4})$/);
  const piece = avis ? "Avis d’imposition · revenus " + avis[1] + " (année à confirmer)" : libelleSlot(cle);
  return personne + contexte + " · " + piece;
}

type Props = { revues: RevueNet[]; prets: PretEncours[]; baseMensuelle: number; partiel: boolean; nom: string; dossier: string; lot: LotLu | null; revenu: number; charges: number; manquantes: string[] };

export default function Synthese({revues, prets, baseMensuelle, partiel, nom, dossier, lot, revenu, charges, manquantes}: Props) {
  const pages = (lot?.fichiers ?? []).flatMap(f => f.pages.map(p => ({
    f, p, lien: `/courtier?dossier=${dossier}&preuve=${f.id}&page=${p.page}`,
  })));
  const operations = pages.flatMap(({f,p,lien}) => (p.operations ?? []).map(op => ({f,p,lien,op})));
  const recurrentes = echeancesRecurrentes(operations.map(({f,op}) => ({role:f.personneRole ?? "inconnu",op})));
  function rapprochement(libelle: string, montantCentimes: number | null) {
    if (!prets.length) return "Aucun prêt enregistré. Vérifier si une échéance manque au dossier.";
    const choix = proposerRattachement({libelle, montantCentimes}, prets);
    const pret = prets.find(p => p.id === choix.pretId);
    if (pret) return "À confirmer · " + pret.code + (pret.tableauRecu ? " · échéancier reçu" : " · échéancier à demander");
    const codes = prets.filter(p => choix.candidats.includes(p.id)).map(p => p.code);
    return [choix.alerte, ...codes].filter(Boolean).join(" · ");
  }
  const budget = Math.max(0, Math.round(baseMensuelle * 35) - charges * 100);
  const alertes = lot ? controlesDossier(lot) : [];
  return <section className="synthese">
    <div className="bandeau-dossier">
      <small>PRÉ-ÉTUDE · DONNÉES FICTIVES</small>
      <h2>{nom}</h2>
      <dl>
        <div><dt>Revenus déclarés</dt><dd>{euroCentimes(revenu * 100)}</dd></div>
        <div><dt>Base indicative du calcul</dt><dd data-testid="base-foyer">{euroCentimes(Math.round(baseMensuelle * 100))}</dd></div>
        <div><dt>Charges déclarées</dt><dd>{euroCentimes(charges * 100)}</dd></div>
        <div><dt>Disponible / mois</dt><dd>{euroCentimes(budget)}</dd></div>
      </dl>
      {partiel && <p>Revenus partiellement vérifiés · calcul provisoire, certains mois restent à contrôler.</p>}
      <small>Hypothèse indicative à 35 % · {manquantes.length} pièce(s) manquante(s)</small>
    </div>
    <Imprimer />
    <Preparer key={manquantes.join(",")} pieces={manquantes.map(cle => intitule(cle))} />
    <div className="fiche-pdf">
      <h2>Justificatifs en attente</h2>
      <ul>{manquantes.map(cle => <li key={cle}>{intitule(cle)}</li>)}</ul>
      <p>Estimation sur la base indiquée ci-dessus. Relecture du courtier requise avant toute utilisation.</p>
    </div>
    <Assistant dossier={dossier} index={{
      revenus: pages.filter(({f}) => f.type === "bulletin").map(({f,p,lien}) => {
        const revue = revues.find(v => v.fichier_id === f.id && v.page === p.page);
        const personne = f.personneRole === "coemprunteur" ? "Co-emprunteur" : "Emprunteur";
        const valeurs = [
          revue?.montant_centimes != null ? "Relecture courtier " + euroCentimes(revue.montant_centimes) : "À vérifier",
          p.netImposable != null && "Net imposable lu " + euroCentimes(p.netImposable),
          p.netAvantImpot != null && "Avant impôt " + euroCentimes(p.netAvantImpot),
          p.netVerse != null && "Versé " + euroCentimes(p.netVerse),
          p.cumulAnnuel != null && "Cumul annuel " + euroCentimes(p.cumulAnnuel),
        ].filter(Boolean);
        return {texte:[personne, p.titulaire || "Titulaire à vérifier", p.mois || "Mois à préciser", ...valeurs, f.nom + " p. " + p.page].join(" · "), lien};
      }),
      credits: operations.filter(({op})=>["Échéance possible","BPPF à identifier"].includes(op.nature))
        .map(({f,p,lien,op})=>({texte:[op.nature,op.date ?? "Date à vérifier",
          op.centimes == null ? "Montant à vérifier" : euroCentimes(op.centimes),
          op.nature === "Échéance possible" ? rapprochement(op.extrait,op.centimes) : "Nature à vérifier",
          f.nom + " p. " + p.page].join(" · "),lien})),
      pieces: manquantes.map(cle => ({texte:intitule(cle)})),
      controles: alertes.map(a => ({texte:a.motif + " · " + a.nom + " p. " + a.page, lien:`/courtier?dossier=${dossier}&preuve=${a.fichier}&page=${a.page}`})),
      comptes: operations.map(({f,p,lien,op}) => ({texte:op.nature + " · " + op.extrait + " · " + f.nom + " p. " + p.page, lien})),
    }} />
    <h2>Points à contrôler</h2>
    {!alertes.length && <p className="muted">Contrôle manuel des pièces requis.</p>}
    {alertes.map((a,i) => <p key={i}>{a.motif} · <a href={`/courtier?dossier=${dossier}&preuve=${a.fichier}&page=${a.page}`}>{a.nom} · page {a.page}</a></p>)}
    <h2>Relevés bancaires</h2>
    <p>Indices à confirmer sur la pièce originale. Aucun montant ajouté aux charges.</p>
    {recurrentes.map(r => <p key={r.role+r.reference+r.centimes}>
      {r.reference} · {r.role} · {euroCentimes(r.centimes)} observés sur {r.mois.length} mois distincts. Vérifier le rattachement au prêt.
    </p>)}
    {!operations.length && <p>Aucune ligne identifiée. Vérifier les relevés manuellement.</p>}
    {operations.map(({f,p,lien,op},i) => <details key={i}>
      <summary>{op.nature} · {op.date ?? "Date à vérifier"} · {op.centimes == null ? "Montant à vérifier" : euroCentimes(op.centimes)}</summary>
      <p>{op.extrait}</p>
      {op.nature === "Échéance possible" && <p data-testid="rapprochement">{rapprochement(op.extrait, op.centimes)}</p>}<a href={lien}>{f.nom} · page {p.page}</a>
    </details>)}
  </section>;
}
