import Tableau from "./tableau";
import { libelleSlot } from "@/lib/checklist-pieces";
import ActualiserSuivi from "../client/suivi/[id]/actualiser";
import Synthese from "./synthese";
import { exigerAccesDemo } from "@/lib/acces-demo";
import { lireActeurDemo } from "@/lib/acteur-demo";
import { dossiersVisiblesPour } from "@/lib/cabinets";
import { lireJournal } from "@/lib/journal";
import { euroCentimes, libelleMois } from "@/lib/lecture-dossier";
import { proposerRevenuCDI } from "@/lib/revenu-cdi";
import ControleLot from "@/app/controle-lot";
import { lotDocumentaire, revuesNet } from "@/lib/lots";
import Link from "next/link";
import { database } from "@/lib/db";
import { bulletinDemo, estimation, euros } from "@/lib/estimation";
import { biens, categoriesPieces, euroDate, situations } from "@/lib/dossier";
import { cabinetsDemo, rolesPersonne, situationsFamiliales } from "@/lib/personnes";
import { estFaceIdentite, facesIdentite, statutIdentite } from "@/lib/identite";
import { examiner } from "./actions";
import { ajouterNotePage, arreterRelanceReception, creerRelance } from "./suivi-actions";
import { lignesSalairesPreuve } from "@/lib/salaires-preuve";
import { rapprocherRevenus } from "@/lib/rapprochement-revenus";
import { calculerRevenuRetenu, montantsFoyerPourEstimation } from "@/lib/revenu-retenu";
import { lireNet } from "@/lib/net-verifie";
import RevenusPreuve from "./revenus-preuve";
import PreuvePanneau, { type PreuveSelection } from "./preuve-panneau";
import CreditsEncours from "./credits-encours";
import {
  commissionsDuDossier,
  compromisDuDossier,
  demandesPiecesPret,
  echeancesDuDossier,
  pretsDuDossier,
  simulationsDuDossier,
} from "@/lib/credits-dossier";
import { LIBELLE_TAUX } from "@/lib/simulation";

export const dynamic = "force-dynamic";

export default async function Courtier({
  searchParams,
}: {
  searchParams: Promise<{ vue?: string; dossier?: string; preuve?: string; page?: string; citation?: string; focus?: string }>;
}) {
  await exigerAccesDemo();
  const acteur = await lireActeurDemo();
  if (acteur.role === "agence") {
    return (
      <section className="page-title">
        <h1>Dossiers clients</h1>
        <p role="status">Vue agence : utilisez <Link href="/agence">l’espace agence</Link> (pas d’accès pièces).</p>
      </section>
    );
  }
  if (acteur.revoque) {
    return (
      <section className="page-title">
        <h1>Dossiers clients</h1>
        <p role="alert">Accès révoqué — invitation inactive.</p>
        <p><Link href="/demo-acteur">Changer d’acteur</Link></p>
      </section>
    );
  }
  const { vue, dossier, preuve, page: pageParam, focus } = await searchParams;
  const db = await database();
  const rows = (acteur.role === "courtier" || acteur.role === "responsable" || acteur.role === "collaborateur")
    && acteur.cabinetId
    ? await dossiersVisiblesPour(acteur)
    : [];
  const selection = rows.find((row) => row.id === dossier);
  const lot = selection ? await lotDocumentaire(selection.id) : null;
  const revues = selection ? await revuesNet(selection.id) : [];
  const moisDepot = selection
    ? new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", timeZone: "Europe/Paris" }).format(selection.created_at)
    : "";
  const nomEmprunteur = selection?.nom_emprunteur?.trim() || selection?.nom || "";
  const nomCo = selection?.nom_coemprunteur?.trim() || null;
  const proposition = lot && selection?.situation === "cdi"
    ? proposerRevenuCDI(lot, moisDepot, { role: "emprunteur", nom: nomEmprunteur, revues })
    : null;
  const propositionCo = lot && nomCo && selection?.situation_coemprunteur === "cdi"
    ? proposerRevenuCDI(lot, moisDepot, { role: "coemprunteur", nom: nomCo, revues })
    : null;
  const pieces = selection ? (await db.query(
    `SELECT categorie, nom, motif_identite, verifiee_le, revision_identite, personne_role, motif_lisibilite,
            statut_lecture, detail_lecture
     FROM justificatifs WHERE dossier_id = $1 ORDER BY personne_role, categorie`, [selection.id],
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
  const referenceISO = moisDepot.length === 7 ? `${moisDepot}-01` : moisDepot;
  const revenusRetenus = lot && selection
    ? calculerRevenuRetenu({
      lot,
      nomEmprunteur,
      nomCoemprunteur: nomCo,
      revenuDeclare: selection.revenu,
      revenuDeclareCo: selection.revenu_coemprunteur,
      referenceISO,
      revues,
    })
    : [];
  const foyerEstime = revenusRetenus.length
    ? montantsFoyerPourEstimation(revenusRetenus)
    : null;
  const retenuHumainEmp = revenusRetenus.find((l) => l.role === "emprunteur");
  const retenuHumainCo = revenusRetenus.find((l) => l.role === "coemprunteur");
  // Priorité : fiscal dossier → moyenne H-base des validations humaines → déclaré.
  const retenu = selection && (
    selection.revenu_fiscal != null
      ? Number(selection.revenu_fiscal)
      : retenuHumainEmp?.retenuCentimes != null
        ? retenuHumainEmp.retenuCentimes / 100
        : Number(selection.revenu_retenu ?? selection.revenu)
  );
  const retenuCo = selection && (
    selection.revenu_fiscal_co != null
      ? Number(selection.revenu_fiscal_co)
      : retenuHumainCo?.retenuCentimes != null
        ? retenuHumainCo.retenuCentimes / 100
        : Number(selection.revenu_coemprunteur)
  );
  const revenuFoyer = (retenu ?? 0) + (retenuCo ?? 0);
  const eurosFiscaux = new Intl.NumberFormat("fr-FR", {
    style: "currency", currency: "EUR", minimumFractionDigits: 2,
  });
  const messagesClient=selection?(await db.query("SELECT id, date, detail FROM dossier_evenements WHERE dossier_id=$1 AND type='message_client' ORDER BY id DESC",[selection.id])).rows:[];
  const consultation = selection && (await db.query(
    "SELECT date FROM dossier_evenements WHERE dossier_id = $1 AND type = 'consultation'", [selection.id],
  )).rows[0];
  const resultat = selection && estimation(selection.prix, selection.apport, selection.duree,
    Number(selection.taux),
    foyerEstime ? foyerEstime.emprunteur + foyerEstime.coemprunteur : revenuFoyer,
    selection.charges);
  const action = selection && examiner.bind(null, selection.id);

  const salaires = lot && selection
    ? lignesSalairesPreuve({
      lot,
      nomEmprunteur,
      nomCoemprunteur: nomCo,
      referenceISO,
      revues,
    })
    : [];

  const rapprochements = lot && selection
    ? rapprocherRevenus({
      lot,
      nomEmprunteur,
      nomCoemprunteur: nomCo,
      revenuDeclare: selection.revenu,
      revenuDeclareCo: selection.revenu_coemprunteur,
      revenuFiscal: selection.revenu_fiscal,
      revenuFiscalCo: selection.revenu_fiscal_co,
      revues,
      anneeReference: lot.annee,
      referenceISO,
    })
    : [];
  const alertesRevenu = revenusRetenus.flatMap((l) => l.alertes);
  const prets = selection ? await pretsDuDossier(selection.id) : [];
  const echeances = selection ? await echeancesDuDossier(selection.id) : [];
  const demandesPret = selection ? await demandesPiecesPret(selection.id) : [];
  const commissions = selection ? await commissionsDuDossier(selection.id) : [];
  const compromis = selection ? await compromisDuDossier(selection.id) : [];
  const simulations = selection ? await simulationsDuDossier(selection.id) : [];
  const journal = selection ? await lireJournal(selection.id, acteur.role) : [];
  const relances = selection ? (await db.query(
    `SELECT id, piece_manquante, canal, modele, statut, motif_blocage, cree_le, envoyee_le, arretee_le
     FROM relances WHERE dossier_id::text = $1 ORDER BY cree_le`,
    [selection.id],
  )).rows : [];

  let preuveSelection: PreuveSelection | null = null;
  if (selection && lot && preuve && pageParam) {
    const pageNum = Number(pageParam);
    const fichier = lot.fichiers.find((f) => f.id === preuve);
    const page = fichier?.pages.find((p) => p.page === pageNum);
    if (fichier && page) {
      const revue = revues.find((r) => r.fichier_id === fichier.id && r.page === page.page);
      const net = lireNet((page as { interpretation?: Parameters<typeof lireNet>[0] }).interpretation);
      const ia = (page as { interpretation?: Parameters<typeof lireNet>[0] }).interpretation;
      const employeurs = ia?.etat==="lu" ? ia.extraits.filter(e=>e.champ==="employeur") : [];
      const co = fichier.personneRole==="coemprunteur";
      const personne = fichier.personneRole==="commun" ? null : co ? nomCo : nomEmprunteur;
      const concorde = personne && page.titulaire && personne.trim().toLowerCase()===page.titulaire.trim().toLowerCase();
      const cdi = concorde && (co ? selection.situation_coemprunteur : selection.situation)==="cdi";
      const date = cdi ? (co ? selection.debut_cdi_co : selection.debut_cdi) : null;
      preuveSelection = {
        bulletin:fichier.type==="bulletin",
        employeur:employeurs.length===1 ? employeurs[0].valeur : null,
        contrat:cdi ? "CDI" : null,
        entree:date ? String(date).split("-").reverse().join("/") : null,
        cumul:page.cumulAnnuel ?? null,
        nature:net ? "avant" : page.netImposable!=null ? "imposable" : page.netAvantImpot!=null ? "avant" : null,
        documents:lot.fichiers.filter(f=>f.type===fichier.type&&f.pages.length).map(f=>({id:f.id,nom:f.nom,pages:f.pages.map(p=>p.page)})),
        fichierId: fichier.id,
        page: page.page,
        totalPages: fichier.pages.length,
        mediaType: "application/pdf",
        libelle: `${fichier.type} · ${fichier.nom}`,
        titulaire: page.titulaire,
        mois: page.mois,
        citation: revue?.citation ?? net?.citation
          ?? (page.netImposable != null ? "Net imposable" : page.netAvantImpot != null ? "Net avant impôt" : null),
        proposition: net ? (net.montant / 100).toFixed(2) : page.netImposable != null
          ? (page.netImposable / 100).toFixed(2)
          : page.netAvantImpot != null ? (page.netAvantImpot / 100).toFixed(2) : null,
        versionInterpretation: JSON.stringify((page as { interpretation?: unknown }).interpretation ?? null),
        decisionHumaine: revue ? {
          montant: revue.montant_centimes == null ? null : (revue.montant_centimes / 100).toFixed(2),
          citation: revue.citation,
          decision: "validée",
        } : null,
      };
      const { rows: media } = await db.query(
        `SELECT media_type, media_type_lecture FROM fichiers_analyses WHERE id::text = $1`, [fichier.id],
      );
      if (media[0]?.media_type_lecture || media[0]?.media_type) {
        preuveSelection.mediaType = media[0].media_type_lecture || media[0].media_type;
      }
      const { rows: decision } = await db.query(
        `SELECT decision FROM revues_net WHERE fichier_id::text = $1 AND page = $2 ORDER BY id DESC LIMIT 1`,
        [fichier.id, page.page],
      );
      if (preuveSelection.decisionHumaine && decision[0]) {
        preuveSelection.decisionHumaine.decision = decision[0].decision;
      }
    }
  }

  return (
    <>
      {preuveSelection?.bulletin ? <div className="entete-paies">
        <Link href={"/courtier?dossier="+selection?.id} aria-label="Retour au dossier"><span aria-hidden="true">‹</span>{preuveSelection.titulaire ?? "Titulaire à vérifier"} <span>/</span> {preuveSelection.mois && /^\d{4}-(0[1-9]|1[0-2])$/.test(preuveSelection.mois) ? new Date(preuveSelection.mois+"-01T12:00:00Z").toLocaleDateString("fr-FR",{month:"long",year:"numeric",timeZone:"UTC"}).replace(/^./,s=>s.toUpperCase()) : "Période à vérifier"}</Link>
        <h1>Contrôle des revenus</h1>
      </div> : <div className={selection?"page-title fiche-titre":"hors-ecran"}>
        <p className="repere">Dossiers{selection ? "  /  "+String(selection.id).slice(0,8).toUpperCase() : ""}</p>
        <h1>{selection ? selection.nom : "Dossiers clients"} {selection&&<span className="statut">{selection.statut}</span>}</h1>
        {!selection && <p className="muted">Sélectionnez un dossier pour vérifier les pièces et préparer le suivi.</p>}
      </div>}
      <ActualiserSuivi/>
      {!selection ? <Tableau nomProfil={acteur.code==="courtier-nord"?"Jacques":acteur.label} moisActuel={new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Paris"}).format(new Date()).slice(0,7)}  clients={vue==="clients"} dossiers={rows.map(row=>({
        id:row.id, nom:vue==="clients" ? [row.nom_emprunteur,row.nom_coemprunteur].filter(Boolean).join(" & ")||row.nom : row.nom, statut:row.statut, prix:Number(row.prix),
        mois:new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Paris"}).format(row.created_at).slice(0,7), bien:row.type_bien==="neuf"?"Neuf":row.type_bien==="ancien"?"Ancien":"Immobilier", apport:Number(row.apport),
        date:new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris"}).format(row.created_at),
      }))}/> : <>
      <div className="onglets parcours-pro">
        <a href="#synthese">Synthèse</a><a href="#revenus">Revenus</a><a href="#banque">Comptes</a>
        <a href="#documents">Documents</a><a href="#journal">Historique</a><a href="#suivi">Suivi</a>
      </div>
      <div className={`courtier${preuveSelection ? " courtier-preuve-ouverte" : ""}`}>


        {selection && resultat && <div className="details">
          <Synthese profil={acteur.code} commissions={commissions} personnes={[
            {nom:nomEmprunteur,base:retenu,declare:Number(selection.revenu),origine:selection.revenu_fiscal!=null?"Fiscal saisi":retenuHumainEmp?.retenuCentimes!=null?"Moyenne contrôlée":selection.revenu_retenu!=null?"Saisie courtier":"Déclaré",mois:retenuHumainEmp?.mois.filter(m=>m.entreDansCalcul).map(m=>m.periode)??[]},
            ...(nomCo?[{nom:nomCo,base:retenuCo,declare:Number(selection.revenu_coemprunteur),origine:selection.revenu_fiscal_co!=null?"Fiscal saisi":retenuHumainCo?.retenuCentimes!=null?"Moyenne contrôlée":"Déclaré",mois:retenuHumainCo?.mois.filter(m=>m.entreDansCalcul).map(m=>m.periode)??[]}]:[])
          ]} echeances={echeances} compromis={compromis} dates={[selection.debut_cdi, ...(selection.nom_coemprunteur ? [selection.debut_cdi_co] : [])]} prix={Number(selection.prix)} apport={Number(selection.apport)} total={new Set<string>([...manquantes,...pieces.map(p=>p.categorie).filter(c=>!c.startsWith("complement_"))]).size} verrouille={verrouille} revues={revues} prets={prets} baseMensuelle={revenuFoyer} partiel={foyerEstime?.source === "partiel"} key={acteur.code+":"+selection.id} nom={selection.nom} dossier={selection.id} lot={lot} revenu={Number(selection.revenu) + Number(selection.revenu_coemprunteur)} charges={Number(selection.charges)} manquantes={manquantes} />
          <section className="resume">
            <div className="resume-entete">
              <div>
                <p className="date">Reçu le {new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" }).format(selection.created_at)}</p>
                <h2>{selection.nom}</h2>
                {selection.nom_emprunteur && <p className="muted">Emprunteur · {selection.nom_emprunteur}</p>}
                {selection.nom_coemprunteur && <p className="muted">Co-emprunteur · {selection.nom_coemprunteur}</p>}
                {selection.situation_familiale && <p className="muted">
                  Situation familiale · {situationsFamiliales[selection.situation_familiale as keyof typeof situationsFamiliales] ?? selection.situation_familiale}
                </p>}
                {(selection.cabinet_id || selection.cabinet_destinataire) && <p className="muted">
                  Cabinet · {cabinetsDemo[(selection.cabinet_id || selection.cabinet_destinataire) as keyof typeof cabinetsDemo]
                    ?? selection.cabinet_id ?? selection.cabinet_destinataire}
                </p>}
                {selection.agence_id && <p className="muted">Origine agence · {selection.agence_id}</p>}
                {consultation && <p className="date">Première consultation · {euroDate.format(consultation.date)}</p>}
                {manquantes.length > 0 && <p className="date">{manquantes.length} pièce(s) requise(s) manquante(s)</p>}
              </div>
              <span className="statut">{selection.statut}</span>
            </div>
            <dl className="projet-chiffres">
              <div><dt>Prix du bien</dt><dd>{euros.format(selection.prix)}</dd></div>
              <div><dt>Apport</dt><dd>{euros.format(selection.apport)}</dd></div>
              <div><dt>Durée</dt><dd>{selection.duree} ans</dd></div>
              <div><dt>Taux annuel</dt><dd>{selection.taux == null ? "À préciser" : selection.taux + " %"}</dd></div>
              <div><dt>Charges mensuelles</dt><dd>{euros.format(selection.charges)}</dd></div>
              {selection.type_bien && <div><dt>Type de bien</dt><dd>{biens[selection.type_bien as keyof typeof biens]}</dd></div>}
            </dl>
          </section>
          <section id="revenus" className="controle-revenus">
            <h2>Revenus · preuve au clic</h2>
            <p className="muted">Un clic ouvre la bonne pièce à droite, à la bonne page. Aucune relance OCR automatique.</p>
            {(selection.situation === "public" || selection.situation_coemprunteur === "public") &&
              <p role="status">Fonction publique · vérifier l’ancienneté sur justificatif si la date d’entrée manque.</p>}
            {selection.situation && <p className="muted">Emprunteur · {situations[selection.situation as keyof typeof situations]}
              {selection.debut_cdi && <> depuis le {selection.debut_cdi.split("-").reverse().join("/")}</>}
            </p>}
            {selection.debut_cdi_co && <p className="muted">CDI du co-emprunteur depuis le {selection.debut_cdi_co.split("-").reverse().join("/")}</p>}
            {salaires.length > 0 && (
              <RevenusPreuve dossierId={selection.id} lignes={salaires} preuveActive={focus ?? null} />
            )}
            {alertesRevenu.length > 0 && (
              <div className="alerte-revenu" role="alert">
                <strong>Alerte revenu</strong>
                <ul>
                  {alertesRevenu.map((texte) => <li key={texte}>{texte}</li>)}
                </ul>
              </div>
            )}
            <dl className="mesures revenus">
              <div><dt>Déclaré par l’emprunteur</dt><dd className="montant">{euros.format(selection.revenu)}</dd></div>
              <div><dt>Extraction simulée</dt><dd className="montant">{selection.bulletin_demo ? euros.format(bulletinDemo.revenu) : "—"}</dd></div>
              <div className="retenu">
                <dt>Revenu retenu · emprunteur</dt>
                <dd className="montant">{euros.format(retenu ?? 0)}</dd>
              </div>
              {selection.situation_coemprunteur && <>
                <div>
                  <dt>Co-emprunteur déclaré · {situations[selection.situation_coemprunteur as keyof typeof situations]}</dt>
                  <dd className="montant">{euros.format(selection.revenu_coemprunteur)}</dd>
                </div>
                <div className="retenu">
                  <dt>Revenu retenu · co-emprunteur</dt>
                  <dd className="montant">{euros.format(retenuCo ?? 0)}</dd>
                </div>
                {selection.revenu_fiscal_co !== null && (
                  <div>
                    <dt>Revenu fiscal retenu du co-emprunteur</dt>
                    <dd className="montant">{eurosFiscaux.format(Number(selection.revenu_fiscal_co))}</dd>
                  </div>
                )}
                <div className="retenu">
                  <dt>Revenu total retenu pour le foyer</dt>
                  <dd className="montant">{euros.format(revenuFoyer)}</dd>
                </div>
              </>}
            </dl>
            {revenusRetenus.length > 0 && (
              <div className="regle-retenu">
                <h3>Règle de calcul du revenu retenu</h3>
                {foyerEstime?.source === "partiel" && <p role="status">Revenus partiellement vérifiés. Certains mois ou revenus restent à contrôler.</p>}
                <p className="muted">Hypothèse H-base (Phase 2, non validée Jacques) : moyenne des nets
                  {" "}<strong>validés humainement</strong> sur la fenêtre H-déc
                  (décembre N−1 + trois derniers mois). Un mois hors fenêtre n’entre pas dans la moyenne.</p>
                {revenusRetenus.map((ligne) => (
                  <div key={ligne.role} className="regle-retenu-personne">
                    <p><strong>{rolesPersonne[ligne.role]} · {ligne.nom}</strong></p>
                    <p className="muted">{ligne.regle}</p>
                    <ul className="checklist-mois">
                      {ligne.mois.map((m) => (
                        <li key={`${ligne.role}-${m.periode}`}>
                          {libelleMois(m.periode)}
                          {" · "}
                          {m.montantCentimes == null ? "—" : euroCentimes(m.montantCentimes)}
                          {" · "}
                          {m.source === "validation_humaine" ? "validé humain"
                            : m.source === "proposition" ? "proposition (non retenue)"
                              : "manquant"}
                          {m.entreDansCalcul
                            ? " · entre dans le calcul"
                            : " · n’entre pas dans le calcul"}
                        </li>
                      ))}
                    </ul>
                    {ligne.retenuCentimes == null && (
                      <p className="muted">Aucun mois validé → affichage du déclaré ({euros.format(ligne.declareCentimes / 100)}).</p>
                    )}
                  </div>
                ))}
              </div>
            )}
            {rapprochements.length > 0 && <div className="rapprochement">
              <h3>Rapprochement (hypothèses Phase 2)</h3>
              {rapprochements.map((ligne) => (
                <div key={ligne.role} className="rapprochement-ligne">
                  <p><strong>{rolesPersonne[ligne.role]} · {ligne.nom}</strong></p>
                  <ul>
                    <li>Déclaré · {ligne.declare == null ? "—" : euroCentimes(ligne.declare)}</li>
                    <li>Net décembre · {ligne.netDecembre == null ? "—" : euroCentimes(ligne.netDecembre)}</li>
                    <li>Cumul annuel · {ligne.cumulAnnuel == null ? "—" : euroCentimes(ligne.cumulAnnuel)}</li>
                    <li>Fiscal mensuel · {ligne.fiscal == null ? "—" : euroCentimes(ligne.fiscal)}</li>
                    <li>Retenu (validé humain) · {ligne.retenu == null ? "aucune validation" : euroCentimes(ligne.retenu)}</li>
                  </ul>
                  {ligne.explications.map((texte) => <p key={texte} className="muted">{texte}</p>)}
                </div>
              ))}
            </div>}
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
                <h3>{categoriesPieces[categorie] ?? libelleSlot(categorie)}</h3>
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
            {selection.taux == null ? <p>Mensualité disponible indicative (35 % des revenus, charges déduites) · {euros.format(Math.max(0,
              (foyerEstime ? foyerEstime.emprunteur + foyerEstime.coemprunteur : revenuFoyer) * 0.35 - selection.charges))}</p> : <>
            <p className="muted">{LIBELLE_TAUX} · {selection.taux}&nbsp;%.</p>
            {fiscalManquant && <p className="muted">Estimation provisoire en attente du revenu fiscal.</p>}
            <dl className="mesures">
              <div><dt>Mensualité estimée</dt><dd>{euros.format(resultat.mensualite)}</dd></div>
              <div><dt>Endettement</dt><dd>{resultat.endettement.toFixed(1)} %</dd></div>
              <div><dt>Reste à vivre</dt><dd>{euros.format(resultat.reste)}</dd></div>
              <div><dt>Capacité d’emprunt</dt><dd>{euros.format(resultat.capacite)}</dd></div>
            </dl>
            </>}
          </section>
          <section>
            <h2 id="journal">Journal du dossier</h2>
            {messagesClient.map(m=><article key={m.id}><strong>Message du client · {new Date(m.date).toLocaleString("fr-FR",{timeZone:"Europe/Paris"})}</strong><p>{m.detail}</p></article>)}
            {journal.length === 0 && <p className="muted">Aucune entrée.</p>}
            <ul>
              {journal.map((e) => (
                <li key={e.id}>
                  {new Date(e.date).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}
                  {" — "}<strong>{e.type}</strong>
                  {e.page ? ` · p.${e.page}` : ""}
                  {e.detail ? ` · ${e.detail}` : ""}
                  {e.acteurCode ? ` · ${e.acteurCode}` : ""}
                </li>
              ))}
            </ul>
            <form action={ajouterNotePage} className="formulaire" style={{ maxWidth: "28rem" }}>
              <input type="hidden" name="dossierId" value={selection.id} />
              <label>Page<input name="page" type="number" min={1} defaultValue={1} required /></label>
              <label>Note factuelle (pas de santé)<input name="detail" required maxLength={400} placeholder="Ex. Page 1 — identité lisible" /></label>
              <button type="submit">Ajouter une note de page</button>
            </form>
            <p>
              <a className="button secondary" href={`/courtier/export-journal?dossier=${encodeURIComponent(selection.id)}`}>
                Export journal CSV (rôle filtré)
              </a>
            </p>
          </section>
          <section>
            <h2>Relances ciblées</h2>
            {relances.length === 0 && <p className="muted">Aucune relance.</p>}
            <ul>
              {relances.map((r) => (
                <li key={r.id}>
                  {r.piece_manquante} · {r.canal} · <strong>{r.statut}</strong>
                  {r.motif_blocage ? ` · ${r.motif_blocage}` : ""}
                  {(r.statut === "planifiee" || r.statut === "envoyee") && (
                    <form action={arreterRelanceReception} style={{ display: "inline", marginLeft: ".5rem" }}>
                      <input type="hidden" name="dossierId" value={selection.id} />
                      <input type="hidden" name="pieceManquante" value={r.piece_manquante} />
                      <button type="submit">Arrêter (pièce reçue)</button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
            <form action={creerRelance} className="formulaire" style={{ maxWidth: "28rem" }}>
              <input type="hidden" name="dossierId" value={selection.id} />
              <label>Pièce manquante<input name="pieceManquante" defaultValue="identite" required /></label>
              <label>Modèle
                <select name="modele" defaultValue="piece_manquante_courriel">
                  <option value="piece_manquante_courriel">Courriel discret</option>
                  <option value="piece_manquante_sms">SMS discret</option>
                </select>
              </label>
              <label><input type="checkbox" name="ocrSeul" value="1" /> Incertitude OCR seule (doit bloquer)</label>
              <button type="submit">Envoyer / planifier relance</button>
            </form>
          </section>
          {(prets.length > 0 || echeances.length > 0 || simulations.length > 0) && (
            <CreditsEncours
              dossierId={selection.id}
              prets={prets}
              echeances={echeances}
              demandes={demandesPret}
              commissions={commissions}
              compromis={compromis}
              simulations={simulations}
              focus={focus ?? null}
            />
          )}
          <section id="documents" className="documents">
            <h2>Justificatifs</h2>
            <h3>Carte d’identité</h3>
            {Object.entries(facesIdentite).map(([categorie, libelle]) => {
              const piece = pieces.find((element) => element.categorie === categorie);
              return <div key={categorie} className="controle-piece">
                <div className="resume-entete"><strong>{libelle}</strong><span className="statut" data-piece={statutIdentite(piece)}>{statutIdentite(piece)}</span></div>
                {piece && <p><Link href={`/piece/${selection.id}?categorie=${categorie}`} target="_blank">{piece.nom}</Link></p>}
                {piece?.motif_identite && <p>{piece.motif_identite}</p>}
                {piece?.motif_lisibilite && <p role="status">Lisibilité à contrôler · {piece.motif_lisibilite}</p>}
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
              {manquantes.map((categorie) => <li key={categorie}><strong>{categoriesPieces[categorie] ?? libelleSlot(categorie)}</strong><span>Manquante</span></li>)}
            </ul>}
            {autresPieces.length === 0 && !selection.type_fichier && !selection.bulletin_demo && <p>Aucune pièce jointe.</p>}
            <ul className="pieces">
              {autresPieces.map((piece) => <li key={piece.categorie + piece.personne_role}>
                <Link href={`/piece/${selection.id}?categorie=${encodeURIComponent(piece.categorie)}`} target="_blank">
                  <span><strong>{categoriesPieces[piece.categorie] ?? piece.categorie.replace(/_/g, " ")}</strong>
                    <small>{piece.nom} · {rolesPersonne[piece.personne_role as keyof typeof rolesPersonne] ?? piece.personne_role}
                      {piece.statut_lecture === "manuel"
                        ? ` · ${piece.detail_lecture || "Non lisible automatiquement, à traiter à la main"}`
                        : piece.statut_lecture === "converti" ? " · converti pour lecture"
                          : piece.motif_lisibilite ? ` · ${piece.motif_lisibilite} (signalé, pas de relance auto)` : ""}</small>
                  </span>
                </Link>
              </li>)}
              {selection.bulletin_demo && <li><Link href={`/piece/${selection.id}?bulletin=1`} target="_blank">Bulletin de démonstration</Link></li>}
              {selection.type_fichier && <li><Link href={`/piece/${selection.id}`} target="_blank">Pièce déposée</Link></li>}
            </ul>
          </section>
          {lot && <section className="lot-section courtier-lot">
            <h2>Analyse des justificatifs</h2>
            <p className="muted">Titulaire déclaré · {lot.nom}{lot.nomCoemprunteur ? ` · Co-emprunteur · ${lot.nomCoemprunteur}` : ""}</p>
            {proposition && <div>
              <h3>Revenu CDI emprunteur (3 mois)</h3>
              <ul className="pieces">
                {proposition.lignes.map(({ periode, source, net, motif }) => (
                  <li key={`e-${periode}`}>
                    {source ? <Link href={`/courtier?dossier=${selection.id}&preuve=${source.fichier.id}&page=${source.page.page}&focus=emprunteur:${periode}`} scroll={false}>
                      {libelleMois(periode)} · {net == null ? "Montant illisible" : euroCentimes(net)}{motif && ` · ${motif}`}
                    </Link> : <span>{libelleMois(periode)} · {motif}</span>}
                  </li>
                ))}
              </ul>
            </div>}
            {propositionCo && <div>
              <h3>Revenu CDI co-emprunteur (3 mois)</h3>
              <ul className="pieces">
                {propositionCo.lignes.map(({ periode, source, net, motif }) => (
                  <li key={`c-${periode}`}>
                    {source ? <Link href={`/courtier?dossier=${selection.id}&preuve=${source.fichier.id}&page=${source.page.page}&focus=coemprunteur:${periode}`} scroll={false}>
                      {libelleMois(periode)} · {net == null ? "Montant illisible" : euroCentimes(net)}{motif && ` · ${motif}`}
                    </Link> : <span>{libelleMois(periode)} · {motif}</span>}
                  </li>
                ))}
              </ul>
            </div>}
            <ControleLot lot={lot} courtier revues={revues} nomCoemprunteur={nomCo} />
          </section>}
          <section id="suivi" className="suivi-actions">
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
                {pieces.some(p=>p.motif_lisibilite) && <label><input type="checkbox" required name="revuePieces"/> J’ai contrôlé les pièces signalées et leur rubrique.</label>}
                <button name="action" value="valider" disabled={manquantes.length > 0 || fiscalManquant || selection.statut === "Complément demandé"}>Valider la pré-étude</button>
              </div>
            </form>
            </>}
          </section>
        </div>}
        {selection && (
          <PreuvePanneau
            key={`${preuveSelection?.fichierId ?? "vide"}-${preuveSelection?.page ?? 0}`}
            dossierId={selection.id}
            preuve={preuveSelection}
          />
        )}
      </div>
      </>}
    </>
  );
}
