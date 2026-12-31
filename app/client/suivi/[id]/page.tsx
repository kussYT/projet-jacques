import SuiviMobile from "./mobile";
import { exigerSuivi } from "@/lib/suivi-client";
import { exigerAccesDemo } from "@/lib/acces-demo";
import { database } from "@/lib/db";
import { categoriesPieces, euroDate } from "@/lib/dossier";
import { estFaceIdentite, facesIdentite, statutIdentite } from "@/lib/identite";
import {
  groupesJustificatifs,
  comptesPersonnels,
  libelleSlot,
  type CompteChecklist,
  type CreditChecklist,
} from "@/lib/checklist-pieces";
import { notFound } from "next/navigation";
import { lotDocumentaire } from "@/lib/lots";
import ControleLot from "@/app/controle-lot";
import FormulaireAnalyse from "./analyse-formulaire";
import AjouterPiece from "./ajouter-piece";
import ActualiserSuivi from "./actualiser";

const libelles: Record<string, string> = {
  message_client: "Message envoyé",
  consultation: "Consulté par le courtier",
  examen: "En cours de vérification",
  demande: "Complément demandé",
  piece: "Pièce reçue",
  analyse: "Analyse documentaire terminée",
  identite_a_renvoyer: "Nouvelle photo demandée",
  validation: "Pré-étude terminée",
};

function libellePiece(categorie: string) {
  return categoriesPieces[categorie] ?? libelleSlot(categorie);
}

export default async function Suivi({ params }: { params: Promise<{ id: string }> }) {
  await exigerAccesDemo();
  const { id } = await params;
  await exigerSuivi(id);
  if (!/^[\da-f-]{36}$/i.test(id)) notFound();
  const db = await database();
  const [dossiers, pieces, historique] = await Promise.all([
    db.query(
      `SELECT prix, cabinet_destinataire, cabinet_id, nom, statut, complement, created_at, pieces_requises, nom_emprunteur, nom_coemprunteur,
              situation, situation_coemprunteur, debut_cdi::text, debut_cdi_co::text, charges
       FROM dossiers WHERE id::text = $1`,
      [id],
    ),
    db.query(
      "SELECT categorie, nom, motif_identite, motif_lisibilite, verifiee_le, revision_identite, personne_role FROM justificatifs WHERE dossier_id::text = $1",
      [id],
    ),
    db.query("SELECT id, type, date, detail FROM dossier_evenements WHERE dossier_id::text = $1 ORDER BY id", [id]),
  ]);
  const dossier = dossiers.rows[0];
  if (!dossier) notFound();
  const lot = await lotDocumentaire(id);
  const recues = new Set(pieces.rows.map((p: { categorie: string }) => p.categorie));
  const manquantes: string[] = (dossier.pieces_requises as string[]).filter(
    (categorie: string) => !recues.has(categorie),
  );
  const autresPieces = pieces.rows.filter((piece: { categorie: string }) => !estFaceIdentite(piece.categorie));
  const ouvert = historique.rows.some((evenement: { type: string }) => evenement.type === "consultation");

  const reference = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(dossier.created_at);
  const avecCo = Boolean(dossier.nom_coemprunteur);
  const entrees = [
    {
      role: "emprunteur" as const,
      situation: dossier.situation,
      debutCdi: dossier.debut_cdi ? String(dossier.debut_cdi).slice(0, 10) : null,
      nom: dossier.nom_emprunteur ?? "Emprunteur",
    },
    ...(avecCo
      ? [{
        role: "coemprunteur" as const,
        situation: dossier.situation_coemprunteur,
        debutCdi: dossier.debut_cdi_co ? String(dossier.debut_cdi_co).slice(0, 10) : null,
        nom: dossier.nom_coemprunteur as string,
      }]
      : []),
  ];

  const cles = [...recues, ...manquantes];
  const nombre = (prefixe: string) => cles.filter(cle => cle.startsWith(prefixe) && cle.endsWith("_releve_1")).length;
  const comptes: CompteChecklist[] = comptesPersonnels("emprunteur", dossier.nom_emprunteur || "Emprunteur", nombre("compte_emp_"));
  if (avecCo) {
    comptes.push(...comptesPersonnels("coemprunteur", dossier.nom_coemprunteur, nombre("co_compte_co_")));
  }
  const aJoint = [...recues].some((c) => c.includes("joint_"))
    || manquantes.some((c) => c.includes("joint_"));
  if (aJoint && avecCo) {
    comptes.push({ id: "compte_joint_1", libelle: "Compte joint", type: "joint" });
  }

  const creditIds = new Set<string>();
  for (const cle of [...recues, ...manquantes]) {
    const m = cle.match(/^credit_(.+)$/);
    if (m) creditIds.add(m[1]);
  }
  const credits: CreditChecklist[] = [...creditIds].sort().map((cid, i) => ({
    id: cid,
    libelle: cid.startsWith("pret_") ? `Crédit ${cid.slice(5)}` : `Crédit ${i + 1}`,
  }));

  const groupes = groupesJustificatifs(entrees, reference, {
    avisCommun: avecCo && cles.some(cle => cle.startsWith("commun_avis_")),
    comptes,
    credits,
    recues,
  });

  return (
    <>
      <ActualiserSuivi />
      <SuiviMobile id={id} nom={dossier.nom} prix={Number(dossier.prix)} personnes={[dossier.nom_emprunteur||"Emprunteur",dossier.nom_coemprunteur].filter(Boolean)}
        cabinet={(dossier.cabinet_id||dossier.cabinet_destinataire)==="cabinet-fictif-nord"?"Cabinet fictif Nord":"Cabinet destinataire"}
        statut={dossier.statut} date={euroDate.format(dossier.created_at)}
        evenements={historique.rows.map(e=>({label:libelles[e.type]||e.type,date:euroDate.format(e.date),message:["demande","message_client","identite_a_renvoyer"].includes(e.type)?e.detail:null}))}
        pieces={cles.filter(cle=>!cle.startsWith("complement_")).map(cle=>({cle,nom:groupes.flatMap(g=>g.slots).find(s=>s.cle===cle)?.libelle||libellePiece(cle),recu:recues.has(cle),reserve:pieces.rows.find(p=>p.categorie===cle)?.motif_lisibilite,verifiee:!!pieces.rows.find(p=>p.categorie===cle)?.verifiee_le}))}
      />
      <div className="suivi-classique" id="detail-suivi">
      <div className="page-title"><h1>Suivi de mon dossier</h1><p className="intro">{dossier.nom}</p></div>
      <div className="onglets"><a href="#historique">Historique</a><a href="#pieces">Mes justificatifs</a></div>
      <div className="grid">
        <section>
          <div className="resume-entete">
            <h2 id="historique">Historique</h2>
            <span className="statut">{ouvert && dossier.statut === "Déposé" ? "Consulté" : dossier.statut}</span>
          </div>
          <ol className="chronologie">
            <li><strong>Dossier envoyé</strong><time>{euroDate.format(dossier.created_at)}</time></li>
            {historique.rows.map((evenement: { id: number; type: string; date: Date; detail: string | null }) => (
              <li key={evenement.id}><strong>{libelles[evenement.type]}</strong><time>{euroDate.format(evenement.date)}</time>
                {evenement.detail && <p>{evenement.detail}</p>}
              </li>
            ))}
          </ol>
          {!ouvert && dossier.statut === "Déposé" && <p className="muted">En attente de la première consultation par le courtier.</p>}
        </section>
        <section data-testid="suivi-justificatifs">
          <h2 id="pieces">Justificatifs</h2>
          <p className="muted">Tu peux compléter un dossier incomplet ici. Photo floue : déjà signalée au courtier — aucune relance automatique.</p>

          <h3>Carte d’identité</h3>
          {Object.entries(facesIdentite).map(([categorie, libelle]) => {
            const piece = pieces.rows.find((element: { categorie: string }) => element.categorie === categorie || element.categorie === `co_${categorie}`);
            const pieceEmp = pieces.rows.find((element: { categorie: string }) => element.categorie === categorie);
            return <div key={categorie} className="controle-piece">
              <div className="resume-entete"><strong>{libelle}</strong><span className="statut" data-piece={statutIdentite(pieceEmp)}>{statutIdentite(pieceEmp)}</span></div>
              {pieceEmp && <p className="muted">{pieceEmp.nom}</p>}
              {pieceEmp?.motif_identite && <p>{pieceEmp.motif_identite}</p>}
              {pieceEmp?.motif_lisibilite && <p className="alerte-lisibilite">{pieceEmp.motif_lisibilite} — signalé au courtier, sans relance client.</p>}
              {dossier.statut !== "Pré-étude validée" && !pieceEmp?.verifiee_le &&
                <AjouterPiece key={pieceEmp?.revision_identite ?? categorie} id={id} categorie={categorie}
                  libelle={pieceEmp ? "Remplacer la photo" : "Ajouter la photo"} />}
              {piece && piece.categorie !== categorie && null}
            </div>;
          })}

          <h3>Liste personnalisée</h3>
          {groupes.filter((g) => g.categorie !== "identite").map((groupe) => (
            <article key={groupe.id} className="justif-groupe" data-groupe={groupe.id}>
              <header className="justif-groupe-entete">
                <strong>{groupe.titre}</strong>
                <span className="muted">{groupe.contexte}</span>
              </header>
              {groupe.moisAttendus && (
                <p className="muted justif-mois">Mois attendus : {groupe.moisAttendus.join(" · ")}</p>
              )}
              <ul className="reception">
                {groupe.slots.map((slot) => {
                  const piece = pieces.rows.find((p: { categorie: string }) => p.categorie === slot.cle);
                  return (
                    <li key={slot.cle}>
                      <strong>{slot.libelle}</strong>
                      <span>{piece ? piece.nom : "En attente"}</span>
                      {piece?.motif_lisibilite && (
                        <small className="alerte-lisibilite"> · {piece.motif_lisibilite}</small>
                      )}
                    </li>
                  );
                })}
              </ul>
            </article>
          ))}

          {dossier.complement && <p>Message du courtier — {dossier.complement}</p>}
          {dossier.statut === "Complément demandé" && <AjouterPiece id={id} categorie="complement" libelle="Pièce complémentaire" />}
          {manquantes.length > 0 && <p className="muted">{manquantes.length === 1 ? "Une pièce requise manque." : `${manquantes.length} pièces requises manquent.`}</p>}
          {manquantes.filter(cle => !estFaceIdentite(cle)).map((categorie) => (
            <AjouterPiece key={categorie} id={id} categorie={categorie} libelle={groupes.flatMap(g => g.slots).find(slot => slot.cle === categorie)?.libelle ?? libellePiece(categorie)} />
          ))}
          {manquantes.length === 0 && dossier.statut !== "Complément demandé" && <p>Aucune pièce en attente.</p>}
          {autresPieces.length > 0 && <ul className="reception">
            {autresPieces.map((piece: { categorie: string; nom: string; motif_lisibilite?: string | null }) => (
              <li key={piece.categorie}>
                <strong>{libellePiece(piece.categorie)}</strong>
                <span>{piece.nom}{piece.motif_lisibilite ? ` · ${piece.motif_lisibilite}` : ""}</span>
              </li>
            ))}
          </ul>}
        </section>
      </div>
      </div>
      <section className="lot-section">
        <h2>Analyse des justificatifs</h2>
        {dossier.statut !== "Pré-étude validée" && <FormulaireAnalyse
          id={id}
          nom={dossier.nom_emprunteur ?? lot?.nom}
          annee={lot?.annee}
          nomCoemprunteur={dossier.nom_coemprunteur}
        />}
        {lot && <ControleLot lot={lot} nomCoemprunteur={dossier.nom_coemprunteur} />}
      </section>
    </>
  );
}
