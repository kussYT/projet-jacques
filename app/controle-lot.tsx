import { rejouerRevueNet, revoirNet } from "@/app/courtier/revoir-net";
import { lireNet, type RevueNet } from "@/lib/net-verifie";
import { interpreterDocument } from "@/app/courtier/interpreter-document";
import { dedupeExtraits, libellesInterpretation, type Interpretation } from "@/lib/interpretation-documentaire";
import Link from "next/link";
import { couverture, euroCentimes, libelleMois, libellesTypePiece, titulaire, type FichierLu, type LotLu } from "@/lib/lecture-dossier";
import { recouperDossier } from "@/lib/recoupement-dossier";

const etatsIA = {
  indisponible: "Lecture IA indisponible. Réessayer ou consulter la pièce.",
  illisible: "Texte illisible ou trop long. Consulter la pièce.",
  a_verifier: "Lecture IA à vérifier sur la pièce source.",
  schema_invalide: "Réponse IA hors schéma. Consulter la pièce.",
  desactive: "Double lecture IA désactivée.",
};

const libellesStatut = {
  accord: "accord script/IA",
  desaccord: "désaccord — valeur script conservée",
  script_seul: "script seul",
  ia_seule: "IA seule — à confirmer",
  absent: "absent",
};

type PageAvecInterpretation = FichierLu["pages"][number] & { interpretation?: Interpretation | null };

const types = libellesTypePiece;

function formaterValeurChamp(valeur: string | number | null) {
  if (valeur == null) return "—";
  if (typeof valeur === "number") return euroCentimes(valeur);
  return valeur;
}

export default function ControleLot({
  lot, courtier = false, revues = [], nomCoemprunteur = null,
}: {
  lot: LotLu;
  courtier?: boolean;
  revues?: RevueNet[];
  nomCoemprunteur?: string | null;
}) {
  const couvertureEmprunteur = couverture(lot, "emprunteur", lot.nom);
  const couvertureCo = nomCoemprunteur || lot.nomCoemprunteur
    ? couverture(lot, "coemprunteur", nomCoemprunteur || lot.nomCoemprunteur || "")
    : null;
  const { mois, incertitudePeriode } = couvertureEmprunteur;
  const manquants = mois.filter((ligne) => ligne.etat === "Manquant");
  const lus = mois.filter((ligne) => ligne.etat === "Lu").length;
  const identite = lot.fichiers.filter((fichier) => fichier.type === "identite");
  const nomPourFichier = (fichier: FichierLu) =>
    (fichier.personneRole === "coemprunteur" ? (nomCoemprunteur || lot.nomCoemprunteur || lot.nom) : lot.nom);
  const identiteConcordante = identite.some((f) => f.pages.some((page) => titulaire(page, nomPourFichier(f)) === "Concorde"))
    && !identite.some((f) => f.pages.some((page) => titulaire(page, nomPourFichier(f)) === "Nom différent"));
  const anomalies = lot.fichiers.flatMap((fichier) => fichier.pages
    .filter((page) => titulaire(page, nomPourFichier(fichier)) !== "Concorde" || (fichier.type === "bulletin" && !page.mois))
    .map((page) => ({ fichier, page })));

  const employeurs = courtier ? lot.fichiers.filter((fichier) => fichier.type === "bulletin")
    .flatMap((fichier) => fichier.pages.flatMap((page: PageAvecInterpretation) => {
      if (titulaire(page, nomPourFichier(fichier)) !== "Concorde" || page.interpretation?.etat !== "lu") return [];
      return page.interpretation.extraits.filter(({ champ }) => champ === "employeur")
        .map(({ valeur }) => ({ fichier, page, valeur }));
    })) : [];
  const employeursDifferents = new Set(employeurs.map(({ valeur }) => valeur.toLocaleLowerCase("fr"))).size > 1;
  const ecartsRecoupement = courtier ? recouperDossier(lot) : [];

  return <div className="lot-resultat">
    <div className="resume-entete"><h3>Bulletins de {lot.annee} · emprunteur</h3><span className="statut">{lus} mois lus sur 12</span></div>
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
    {couvertureCo && <>
      <div className="resume-entete"><h3>Bulletins · co-emprunteur</h3>
        <span className="statut">{couvertureCo.mois.filter((l) => l.etat === "Lu").length} mois lus sur 12</span>
      </div>
      <ul className="lot-mois">
        {couvertureCo.mois.map(({ cle, etat }) => <li key={`co-${cle}`}><span>{libelleMois(cle)}</span><strong data-etat={etat}>{etat}</strong></li>)}
      </ul>
    </>}
    {courtier && <>
      <h3>Rapport de vérification des pièces</h3>
      <p className="muted">Contrôles du lot ci-dessus. Double lecture script/IA et interprétation fournissent des propositions à vérifier ; la décision humaine et la preuve au clic restent prioritaires.</p>
      {ecartsRecoupement.length > 0 && <>
        <h4>Recoupement inter-documents</h4>
        <ul className="pieces">
          {ecartsRecoupement.map((ecart) => (
            <li key={ecart.cle}>
              <p className={ecart.severite === "alerte" ? "lot-alerte" : "muted"}>{ecart.message}</p>
              <small>
                {ecart.preuves.map((preuve, index) => (
                  <span key={`${preuve.fichierId}-${preuve.page}-${index}`}>
                    {index > 0 ? " · " : ""}
                    <Link href={`/document-analyse/${preuve.fichierId}#page=${preuve.page}`} target="_blank">
                      {preuve.libelle} p.{preuve.page}
                    </Link>
                  </span>
                ))}
              </small>
            </li>
          ))}
        </ul>
      </>}
      {employeursDifferents && <p className="lot-alerte">Plusieurs libellés d’employeur à rapprocher :
        {employeurs.map(({ fichier, page, valeur }, index) => (
          <span key={index}> <Link href={`/document-analyse/${fichier.id}#page=${page.page}`} target="_blank">{valeur} · page {page.page}</Link></span>
        ))}
      </p>}
      {!process.env.OLLAMA_MODELE_DOCUMENTS?.trim() && <p className="muted">Interprétation IA locale non configurée.</p>}
      <p className="muted">Montants extraits à contrôler. La pré-étude conserve les valeurs validées séparément.</p>
      <ul className="pieces">
        {lot.fichiers.filter((fichier) => fichier.statutLecture === "manuel").map((fichier) => (
          <li key={`manuel-${fichier.id}`}>
            <Link href={`/document-analyse/${fichier.id}`} target="_blank">
              <span><strong>{types[fichier.type]} · {fichier.nom}</strong>
                <small className="lot-alerte">{fichier.detailLecture
                  ?? "Non lisible automatiquement, à traiter à la main"}</small>
              </span>
            </Link>
          </li>
        ))}
        {lot.fichiers.flatMap((fichier) => fichier.pages.map((page) => (
          <li key={fichier.id + page.page}>
            <Link href={`/document-analyse/${fichier.id}#page=${page.page}`} target="_blank">
              <span><strong>{types[fichier.type]} · {fichier.nom} · page {page.page}
                {fichier.personneRole === "coemprunteur" ? " · co-emprunteur" : fichier.personneRole === "commun" ? " · commun" : " · emprunteur"}
                {fichier.statutLecture === "converti" ? " · converti" : ""}
              </strong>
                <small>{page.methode} · {page.titulaire ?? "Nom non lu"} · {titulaire(page, nomPourFichier(fichier))}
                  {page.mois && " · " + libelleMois(page.mois)}</small>
                {fichier.type === "fiscal" && <small>
                  Année {page.anneeFiscale ?? "à vérifier"}
                  {" · "}Revenus globaux {page.revenusGlobaux == null ? "—" : euroCentimes(page.revenusGlobaux)}
                  {" · "}RFR {page.revenuFiscalReference == null ? "à vérifier" : euroCentimes(page.revenuFiscalReference)}
                </small>}
                {fichier.type === "bulletin" && <small>
                  Net imposable {page.netImposable == null ? "—" : euroCentimes(page.netImposable)}
                  {" · "}Cumul {page.cumulAnnuel == null ? "—" : euroCentimes(page.cumulAnnuel)}
                  {" · "}Versé {page.netVerse === null ? "à vérifier" : euroCentimes(page.netVerse)}
                  {" · "}Avant impôt {page.netAvantImpot === null ? "à vérifier" : euroCentimes(page.netAvantImpot)}
                </small>}
                {fichier.type === "bail" && <small>
                  Loyer {page.loyerMensuel == null ? "à vérifier" : euroCentimes(page.loyerMensuel)}
                  {" · "}Charges {page.chargesLocatives == null ? "—" : euroCentimes(page.chargesLocatives)}
                  {page.dureeBail ? ` · Durée ${page.dureeBail}` : ""}
                </small>}
                {page.champsManquants?.length ? <small> À saisir : {page.champsManquants.join(", ")}</small> : null}
                {page.doubleLecture?.champs?.length ? <small>
                  {" · "}Double lecture : {page.doubleLecture.champs.filter((c) => c.statut === "accord").length} accords
                  {" / "}{page.doubleLecture.champs.filter((c) => c.statut === "desaccord").length} désaccords
                  {" / "}{page.doubleLecture.champs.filter((c) => c.statut === "ia_seule" || c.statut === "script_seul").length} unilatéraux
                </small> : null}
              </span>
            </Link>
          </li>
        )))}
      </ul>
      {lot.fichiers.map((fichier) => (
        <section key={fichier.id}>
          <h4>{fichier.nom}</h4>
          {process.env.OLLAMA_MODELE_DOCUMENTS?.trim() && <form action={interpreterDocument.bind(null, fichier.id)}>
            <button type="submit" className="secondary">Interpréter la pièce avec l’IA</button>
          </form>}
          <ul className="pieces">
            {fichier.pages.map((page: PageAvecInterpretation) => {
              const resultat = page.interpretation;
              const double = page.doubleLecture;
              if (!resultat && !double && fichier.type !== "bulletin") return null;
              const net = lireNet(resultat);
              const historique = revues.filter((revue) => revue.fichier_id === fichier.id && revue.page === page.page);
              return <li key={page.page}>
                <Link href={`/document-analyse/${fichier.id}#page=${page.page}`} target="_blank">
                  Page {page.page} · ouvrir la pièce source
                </Link>
                {double && <>
                  <p className="muted">Double lecture · état IA : {
                    double.iaEtat === "lu" ? "lu"
                      : etatsIA[double.iaEtat as keyof typeof etatsIA] ?? double.iaEtat
                  }</p>
                  {double.champs.length > 0 && <dl className="extraits-piece">
                    {double.champs.map((champ) => (
                      <div key={champ.champ}>
                        <dt>
                          {champ.champ} · {formaterValeurChamp(champ.valeur)}
                          {" · "}{libellesStatut[champ.statut]}
                          {champ.confiance === "haute" ? " · confiance haute" : " · à vérifier"}
                        </dt>
                        <dd>
                          script {formaterValeurChamp(champ.script)}
                          {" · "}IA {formaterValeurChamp(champ.ia)}
                        </dd>
                      </div>
                    ))}
                  </dl>}
                </>}
                {resultat?.etat === "lu" && resultat.etatModele && <p>{etatsIA[resultat.etatModele]}</p>}
                {resultat?.etat === "lu" ? <dl className="extraits-piece">
                  {dedupeExtraits(resultat.extraits).map(({ champ, valeur, citation, origine }, index) => (
                    <div key={`${champ}-${valeur}-${index}`}><dt>{libellesInterpretation[champ]} · {valeur}{origine && ` · ${origine}`}</dt><dd>« {citation} »</dd></div>
                  ))}
                </dl> : resultat && <p>{etatsIA[resultat.etat]}</p>}
                {fichier.type === "bulletin" && <>
                  <form className="form-revue-net" action={revoirNet.bind(null, fichier.id, page.page, JSON.stringify(resultat ?? null))}>
                    <h5>Valider ou corriger le net avant impôt</h5>
                    <label>Montant (€)<input name="montant" inputMode="decimal" defaultValue={net ? (net.montant / 100).toFixed(2) : ""} /></label>
                    <label>Ligne du bulletin<input name="citation" maxLength={300} defaultValue={net?.citation ?? ""} /></label>
                    <div className="bouton-groupe">
                      {net && <button type="submit" name="decision" value="confirmer">Confirmer la proposition</button>}
                      <button type="submit" name="decision" value="corriger">Enregistrer la correction</button>
                      <button type="submit" name="decision" value="illisible" className="secondary">Marquer comme illisible</button>
                    </div>
                  </form>
                  {historique.length > 0 && <details>
                    <summary>Historique des vérifications ({historique.length})</summary>
                    {historique.map((revue) => <form key={revue.id} action={rejouerRevueNet.bind(null, revue.id)}>
                      <p>{revue.montant_centimes === null ? "Illisible" : euroCentimes(revue.montant_centimes)}{revue.citation && ` · ${revue.citation}`}</p>
                      {revue.verdict_relecture && <p>Dernier essai · {
                        { exact: "Résultat exact", incorrect: "Résultat incorrect", a_verifier: "À vérifier" }[revue.verdict_relecture]
                      }</p>}
                      {process.env.OLLAMA_MODELE_DOCUMENTS?.trim() && <button type="submit">Rejouer le test</button>}
                    </form>)}
                  </details>}
                </>}
              </li>;
            })}
          </ul>
        </section>
      ))}
    </>}
  </div>;
}
