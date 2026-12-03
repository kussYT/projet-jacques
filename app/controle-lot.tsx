import Link from "next/link";
import { couverture, euroCentimes, libelleMois, titulaire, type LotLu } from "@/lib/lecture-dossier";

const types = { identite: "Identité", bulletin: "Bulletin", fiscal: "Fiscal" };

export default function ControleLot({ lot, courtier = false }: { lot: LotLu; courtier?: boolean }) {
  const { mois, incertitudePeriode } = couverture(lot);
  const manquants = mois.filter((ligne) => ligne.etat === "Manquant");
  const lus = mois.filter((ligne) => ligne.etat === "Lu").length;
  const identite = lot.fichiers.filter((fichier) => fichier.type === "identite");
  const identiteConcordante = identite.some((f) => f.pages.some((page) => titulaire(page, lot.nom) === "Concorde"))
    && !identite.some((f) => f.pages.some((page) => titulaire(page, lot.nom) === "Nom différent"));
  const anomalies = lot.fichiers.flatMap((fichier) => fichier.pages
    .filter((page) => titulaire(page, lot.nom) !== "Concorde" || (fichier.type === "bulletin" && !page.mois))
    .map((page) => ({ fichier, page })));

  return <div className="lot-resultat">
    <div className="resume-entete"><h3>Bulletins de {lot.annee}</h3><span className="statut">{lus} mois lus sur 12</span></div>
    {!identite.length && <p className="lot-alerte">Ajoute une pièce d’identité pour contrôler le titulaire du dossier.</p>}
    {identite.length > 0 && <p className="muted">
      Identité {identiteConcordante ? "concordante avec le nom déclaré" : "à vérifier par le courtier"}.
    </p>}
    {manquants.length > 0 && <p className="lot-alerte">
      {incertitudePeriode ? "Mois à confirmer. Certaines pages ont une période illisible" : "Bulletins attendus"} — {manquants.map((m) => libelleMois(m.cle)).join(", ")}.
    </p>}
    {anomalies.length > 0 && <p className="lot-alerte">
      {anomalies.length} page(s) à vérifier pour le titulaire ou la période.
    </p>}
    <ul className="lot-mois">
      {mois.map(({ cle, etat }) => <li key={cle}><span>{libelleMois(cle)}</span><strong data-etat={etat}>{etat}</strong></li>)}
    </ul>
    {courtier && <>
      <p className="muted">Montants extraits à contrôler. La pré-étude conserve les valeurs validées séparément.</p>
      <ul className="pieces">
        {lot.fichiers.flatMap((fichier) => fichier.pages.map((page) => (
          <li key={fichier.id + page.page}>
            <Link href={`/document-analyse/${fichier.id}#page=${page.page}`} target="_blank">
              <span><strong>{types[fichier.type]} · {fichier.nom} · page {page.page}</strong>
                <small>{page.methode} · {page.titulaire ?? "Nom non lu"} · {titulaire(page, lot.nom)}
                  {page.mois && " · " + libelleMois(page.mois)}</small>
                {fichier.type === "fiscal" && <small>
                  Année {page.anneeFiscale ?? "à vérifier"} · Revenu fiscal de référence {page.revenuFiscalReference == null
                    ? "à vérifier" : euroCentimes(page.revenuFiscalReference)}
                </small>}
                {fichier.type === "bulletin" && <small>
                  Net versé {page.netVerse === null ? "à vérifier" : euroCentimes(page.netVerse)}
                  {" · "}Avant impôt {page.netAvantImpot === null ? "à vérifier" : euroCentimes(page.netAvantImpot)}
                </small>}
              </span>
            </Link>
          </li>
        )))}
      </ul>
    </>}
  </div>;
}
