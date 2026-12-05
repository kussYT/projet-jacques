import { exigerAccesDemo } from "@/lib/acces-demo";
import { euroCentimes, libelleMois } from "@/lib/lecture-dossier";
import { proposerRevenuCDI } from "@/lib/revenu-cdi";
import ControleLot from "@/app/controle-lot";
import { lotDocumentaire, revuesNet } from "@/lib/lots";
import Link from "next/link";
import { database } from "@/lib/db";
import { bulletinDemo, estimation, euros } from "@/lib/estimation";
import { biens, categoriesPieces, euroDate, situations } from "@/lib/dossier";
import { estFaceIdentite, facesIdentite, statutIdentite } from "@/lib/identite";
import { examiner, ouvrirDossier } from "./actions";

export const dynamic = "force-dynamic";

export default async function Courtier({ searchParams }: { searchParams: Promise<{ dossier?: string }> }) {
  await exigerAccesDemo();
  const { dossier } = await searchParams;
  const db = await database();
  const { rows } = await db.query(`
    SELECT id, nom, statut, prix, apport, duree, taux, revenu, charges, revenu_retenu,
           bulletin_demo, type_fichier, complement, type_bien, situation, situation_coemprunteur, revenu_coemprunteur,
           created_at, debut_cdi::text, debut_cdi_co::text, pieces_requises, revenu_fiscal, revenu_fiscal_co
    FROM dossiers ORDER BY created_at DESC
  `);
  const selection = rows.find((row) => row.id === dossier);
  const lot = selection ? await lotDocumentaire(selection.id) : null;
  const proposition = lot && selection.situation === "cdi" && lot.nom.trim()
    && lot.nom.trim().toLocaleLowerCase("fr") === String(selection.nom).trim().toLocaleLowerCase("fr")
    ? proposerRevenuCDI(lot, new Intl.DateTimeFormat("en-CA", {
      year: "numeric", month: "2-digit", timeZone: "Europe/Paris",
    }).format(selection.created_at))
    : null;
  const pieces = selection ? (await db.query(
    "SELECT categorie, nom, motif_identite, verifiee_le, revision_identite FROM justificatifs WHERE dossier_id = $1 ORDER BY categorie", [selection.id],
  )).rows : [];
  const autresPieces = pieces.filter((piece) => !estFaceIdentite(piece.categorie));
  const manquantes: string[] = selection?.pieces_requises.filter(
    (categorie: string) => !pieces.some((piece) => piece.categorie === categorie),
  ) ?? [];
  const fiscaux: string[] = selection?.pieces_requises.filter(
    (categorie: string) => categorie === "fiscal" || categorie === "fiscal_co",
  ) ?? [];
  const fiscalManquant = fiscaux.some((categorie) =>
    (categorie === "fiscal" ? selection.revenu_fiscal : selection.revenu_fiscal_co) === null,
  );
  const verrouille = selection?.statut === "Pré-étude validée";
  const retenu = selection && Number(selection.revenu_fiscal ?? selection.revenu_retenu ?? selection.revenu);
  const retenuCo = selection && Number(selection.revenu_fiscal_co ?? selection.revenu_coemprunteur);
  const revenuFoyer = retenu + retenuCo;
  const eurosFiscaux = new Intl.NumberFormat("fr-FR", {
    style: "currency", currency: "EUR", minimumFractionDigits: 2,
  });
  const consultation = selection && (await db.query(
    "SELECT date FROM dossier_evenements WHERE dossier_id = $1 AND type = 'consultation'", [selection.id],
  )).rows[0];
  const resultat = selection && estimation(selection.prix, selection.apport, selection.duree,
    Number(selection.taux), revenuFoyer, selection.charges);
  const action = selection && examiner.bind(null, selection.id);

  return (
    <>
      <div className="page-title"><h1>Dossiers clients</h1></div>
      <div className="courtier">
        <section className="inbox">
          <h2>Dossiers reçus <span className="compte">{rows.length}</span></h2>
          {rows.length === 0 && <p>Aucun dossier reçu.</p>}
          <ul className="dossiers">
            {rows.map((row) => (
              <li key={row.id}><form action={ouvrirDossier.bind(null, row.id)}>
                <button aria-current={row.id === selection?.id ? "true" : undefined} aria-label={`Ouvrir le dossier de ${row.nom}`}>
                  <strong>{row.nom}</strong><span>{row.statut}</span>
                </button>
              </form></li>
            ))}
          </ul>
        </section>
        {!selection && rows.length > 0 && <section><p>Choisissez un dossier pour le consulter.</p></section>}
        {selection && resultat && <div className="details">
          <section className="resume">
            <div className="resume-entete">
              <div>
                <p className="date">Reçu le {new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" }).format(selection.created_at)}</p>
                <h2>{selection.nom}</h2>
                {consultation && <p className="date">Première consultation · {euroDate.format(consultation.date)}</p>}
                {manquantes.length > 0 && <p className="date">{manquantes.length} pièce(s) requise(s) manquante(s)</p>}
              </div>
              <span className="statut">{selection.statut}</span>
            </div>
            <dl className="projet-chiffres">
              <div><dt>Prix du bien</dt><dd>{euros.format(selection.prix)}</dd></div>
              <div><dt>Apport</dt><dd>{euros.format(selection.apport)}</dd></div>
              <div><dt>Durée</dt><dd>{selection.duree} ans</dd></div>
              <div><dt>Taux annuel</dt><dd>{selection.taux} %</dd></div>
              <div><dt>Charges mensuelles</dt><dd>{euros.format(selection.charges)}</dd></div>
              {selection.type_bien && <div><dt>Type de bien</dt><dd>{biens[selection.type_bien as keyof typeof biens]}</dd></div>}
            </dl>
          </section>
          <section className="controle-revenus">
            <h2>Revenus</h2>
            {selection.situation && <p className="muted">Emprunteur · {situations[selection.situation as keyof typeof situations]}
              {selection.debut_cdi && <> depuis le {selection.debut_cdi.split("-").reverse().join("/")}</>}
            </p>}
            {selection.debut_cdi_co && <p className="muted">CDI du co-emprunteur depuis le {selection.debut_cdi_co.split("-").reverse().join("/")}</p>}
            <dl className="mesures revenus">
              <div><dt>Déclaré par l’emprunteur</dt><dd>{euros.format(selection.revenu)}</dd></div>
              <div><dt>Extraction simulée</dt><dd>{selection.bulletin_demo ? euros.format(bulletinDemo.revenu) : "—"}</dd></div>
              <div className="retenu"><dt>Revenu retenu</dt><dd>{(selection.revenu_fiscal === null ? euros : eurosFiscaux).format(retenu)}</dd></div>
              {selection.situation_coemprunteur && <>
                <div><dt>Co-emprunteur · {situations[selection.situation_coemprunteur as keyof typeof situations]}</dt><dd>{euros.format(selection.revenu_coemprunteur)}</dd></div>
                {selection.revenu_fiscal_co !== null && <div><dt>Revenu fiscal retenu du co-emprunteur</dt><dd>{eurosFiscaux.format(retenuCo)}</dd></div>}
                <div><dt>Revenu total retenu pour le foyer</dt><dd>{(selection.revenu_fiscal === null && selection.revenu_fiscal_co === null ? euros : eurosFiscaux).format(revenuFoyer)}</dd></div>
              </>}
            </dl>
            {selection.bulletin_demo && <p><Link href={`/piece/${selection.id}?bulletin=1`} target="_blank">Bulletin fictif, page 1</Link> · Net à payer · {bulletinDemo.periode}</p>}
            {!verrouille && !fiscaux.includes("fiscal") && <form action={action} className="actions-revenus">
              <input type="hidden" name="action" value="retenir" />
              <label>Valeur à retenir<select name="source">
                <option value="declared">Revenu déclaré</option>
                {selection.bulletin_demo && <option value="bulletin">Revenu du bulletin fictif</option>}
                <option value="correction">Correction manuelle</option>
              </select></label>
              <label>Montant de la correction (€)<input name="revenu" type="number" min={1} max={100000000} /></label>
              <button>Recalculer la pré-étude</button>
            </form>}
            {fiscaux.map((categorie) => {
              const co = categorie === "fiscal_co";
              const montant = co ? selection.revenu_fiscal_co : selection.revenu_fiscal;
              const disponible = pieces.some((piece) => piece.categorie === categorie);
              return <div key={categorie} className="fiscal">
                <h3>{categoriesPieces[categorie]}</h3>
                {disponible ? <p><Link href={`/piece/${selection.id}?categorie=${categorie}`} target="_blank">Ouvrir le justificatif fiscal</Link></p>
                  : <p className="muted">En attente du justificatif fiscal.</p>}
                {disponible && !verrouille && <form action={action}>
                  <label>Revenu mensuel retenu d’après le document (€)
                    <input name="revenuFiscal" type="number" min={0} max={100000000} step="0.01" defaultValue={montant ?? ""} required />
                  </label>
                  <button name="action" value={categorie}>Retenir le revenu fiscal</button>
                </form>}
              </div>;
            })}
          </section>
          <section className="estimation">
            <h2>Pré-étude indicative</h2>
            {fiscalManquant && <p className="muted">Estimation provisoire en attente du revenu fiscal.</p>}
            <dl className="mesures">
              <div><dt>Mensualité estimée</dt><dd>{euros.format(resultat.mensualite)}</dd></div>
              <div><dt>Endettement</dt><dd>{resultat.endettement.toFixed(1)} %</dd></div>
              <div><dt>Reste à vivre</dt><dd>{euros.format(resultat.reste)}</dd></div>
              <div><dt>Capacité d’emprunt</dt><dd>{euros.format(resultat.capacite)}</dd></div>
            </dl>
          </section>
          <section className="documents">
            <h2>Justificatifs</h2>
            <h3>Carte d’identité</h3>
            {Object.entries(facesIdentite).map(([categorie, libelle]) => {
              const piece = pieces.find((element) => element.categorie === categorie);
              return <div key={categorie} className="controle-piece">
                <div className="resume-entete"><strong>{libelle}</strong><span className="statut" data-piece={statutIdentite(piece)}>{statutIdentite(piece)}</span></div>
                {piece && <p><Link href={`/piece/${selection.id}?categorie=${categorie}`} target="_blank">{piece.nom}</Link></p>}
                {piece?.motif_identite && <p>{piece.motif_identite}</p>}
                {piece && !verrouille && <>
                  {!piece.verifiee_le && <form action={action}>
                    <input type="hidden" name="categorie" value={categorie} />
                    <input type="hidden" name="revision" value={piece.revision_identite} />
                    <div className="bouton-groupe">
                      <button name="action" value="verifier-identite">Marquer comme vérifiée</button>
                    </div>
                  </form>}
                  <form action={action}>
                    <input type="hidden" name="categorie" value={categorie} />
                    <input type="hidden" name="revision" value={piece.revision_identite} />
                    <label>Motif du renvoi
                      <input name="motif" maxLength={500} placeholder="Ex. la date est coupée" required />
                    </label>
                    <div className="bouton-groupe">
                      <button className="secondary" name="action" value="renvoyer-identite">Demander une nouvelle photo</button>
                    </div>
                  </form>
                </>}
              </div>;
            })}
            <h3>Autres pièces</h3>
            {manquantes.length > 0 && <ul className="reception">
              {manquantes.map((categorie) => <li key={categorie}><strong>{categoriesPieces[categorie]}</strong><span>Manquante</span></li>)}
            </ul>}
            {autresPieces.length === 0 && !selection.type_fichier && !selection.bulletin_demo && <p>Aucune pièce jointe.</p>}
            <ul className="pieces">
              {autresPieces.map((piece) => <li key={piece.categorie}>
                <Link href={`/piece/${selection.id}?categorie=${encodeURIComponent(piece.categorie)}`} target="_blank">
                  <span><strong>{categoriesPieces[piece.categorie] ?? "Pièce complémentaire"}</strong><small>{piece.nom}</small></span>
                </Link>
              </li>)}
              {selection.bulletin_demo && <li><Link href={`/piece/${selection.id}?bulletin=1`} target="_blank">Bulletin de démonstration</Link></li>}
              {selection.type_fichier && <li><Link href={`/piece/${selection.id}`} target="_blank">Pièce déposée</Link></li>}
            </ul>
          </section>
          {lot && <section className="lot-section courtier-lot">
            <h2>Analyse des justificatifs</h2>
            <p className="muted">Titulaire déclaré · {lot.nom}</p>
            {proposition && <div>
              <h3>Revenu CDI sur trois mois</h3>
              <p className="muted">Trois mois civils précédant le dépôt. Vérifier les périodes complètes, le salaire habituel et les primes sur les pièces sources.</p>
              <ul className="pieces">
                {proposition.lignes.map(({ periode, source, net, motif }) => (
                  <li key={periode}>
                    {source ? <Link href={`/document-analyse/${source.fichier.id}#page=${source.page.page}`} target="_blank">
                      {libelleMois(periode)} · {net == null ? "Montant illisible" : euroCentimes(net)}{motif && ` · ${motif}`}
                    </Link> : <span>{libelleMois(periode)} · {motif}</span>}
                  </li>
                ))}
              </ul>
              <p>{proposition.moyenne === null ? "Revenu de référence à déterminer manuellement."
                : `Moyenne indicative avant impôt : ${euroCentimes(proposition.moyenne)} par mois.`}</p>
              <p className="muted">L’avis d’imposition sert au rapprochement annuel. Cette moyenne est indicative et ne modifie pas le revenu retenu.</p>
            </div>}
            <ControleLot lot={lot} courtier revues={await revuesNet(selection.id)} />
          </section>}
          <section className="suivi-actions">
            <h2>Suivi</h2>
            {selection.complement && <p>{selection.complement}</p>}
            {!verrouille && <>
            {["Déposé", "Complément reçu"].includes(selection.statut) && <form action={action}>
              <div className="bouton-groupe">
                <button className="secondary" name="action" value="examen">Commencer la vérification</button>
              </div>
            </form>}
            <form action={action}>
              <label>Pièce ou précision à demander<textarea name="complement" maxLength={500} required /></label>
              <div className="bouton-groupe">
                <button className="secondary" name="action" value="complement">Demander un complément</button>
              </div>
            </form>
            <form action={action}>
              {(manquantes.length > 0 || fiscalManquant || selection.statut === "Complément demandé") &&
                <p className="muted">Les pièces et revenus requis doivent être renseignés avant de valider.</p>}
              <div className="bouton-groupe">
                <button name="action" value="valider" disabled={manquantes.length > 0 || fiscalManquant || selection.statut === "Complément demandé"}>Valider la pré-étude</button>
              </div>
            </form>
            </>}
          </section>
        </div>}
      </div>
    </>
  );
}
