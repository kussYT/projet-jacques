import { exigerAccesDemo } from "@/lib/acces-demo";
import { database } from "@/lib/db";
import { categoriesPieces, euroDate } from "@/lib/dossier";
import { estFaceIdentite, facesIdentite, statutIdentite } from "@/lib/identite";
import { notFound } from "next/navigation";
import { lotDocumentaire } from "@/lib/lots";
import ControleLot from "@/app/controle-lot";
import FormulaireAnalyse from "./analyse-formulaire";
import AjouterPiece from "./ajouter-piece";
import ActualiserSuivi from "./actualiser";

const libelles: Record<string, string> = {
  consultation: "Consulté par le courtier",
  examen: "En cours de vérification",
  demande: "Complément demandé",
  piece: "Pièce reçue",
  analyse: "Analyse documentaire terminée",
  identite_a_renvoyer: "Nouvelle photo demandée",
  validation: "Pré-étude terminée",
};

export default async function Suivi({ params }: { params: Promise<{ id: string }> }) {
  await exigerAccesDemo();
  const { id } = await params;
  if (!/^[\da-f-]{36}$/i.test(id)) notFound();
  const db = await database();
  const [dossiers, pieces, historique] = await Promise.all([
    db.query("SELECT nom, statut, complement, created_at, pieces_requises, nom_emprunteur, nom_coemprunteur FROM dossiers WHERE id::text = $1", [id]),
    db.query("SELECT categorie, nom, motif_identite, verifiee_le, revision_identite FROM justificatifs WHERE dossier_id::text = $1", [id]),
    db.query("SELECT id, type, date, detail FROM dossier_evenements WHERE dossier_id::text = $1 ORDER BY id", [id]),
  ]);
  const dossier = dossiers.rows[0];
  if (!dossier) notFound();
  const lot = await lotDocumentaire(id);
  const manquantes: string[] = dossier.pieces_requises.filter(
    (categorie: string) => !pieces.rows.some((piece) => piece.categorie === categorie),
  );
  const autresPieces = pieces.rows.filter((piece) => !estFaceIdentite(piece.categorie));
  const ouvert = historique.rows.some((evenement) => evenement.type === "consultation");

  return (
    <>
      <ActualiserSuivi />
      <div className="page-title"><h1>Suivi de mon dossier</h1><p className="intro">{dossier.nom}</p></div>
      <div className="grid">
        <section>
          <div className="resume-entete">
            <h2>Historique</h2>
            <span className="statut">{ouvert && dossier.statut === "Déposé" ? "Consulté" : dossier.statut}</span>
          </div>
          <ol className="chronologie">
            <li><strong>Dossier envoyé</strong><time>{euroDate.format(dossier.created_at)}</time></li>
            {historique.rows.map((evenement) => (
              <li key={evenement.id}><strong>{libelles[evenement.type]}</strong><time>{euroDate.format(evenement.date)}</time>
                {evenement.detail && <p>{evenement.detail}</p>}
              </li>
            ))}
          </ol>
          {!ouvert && dossier.statut === "Déposé" && <p className="muted">En attente de la première consultation par le courtier.</p>}
        </section>
        <section>
          <h2>Pièces et compléments</h2>
          <h3>Carte d’identité</h3>
          {Object.entries(facesIdentite).map(([categorie, libelle]) => {
            const piece = pieces.rows.find((element) => element.categorie === categorie);
            return <div key={categorie} className="controle-piece">
              <div className="resume-entete"><strong>{libelle}</strong><span className="statut" data-piece={statutIdentite(piece)}>{statutIdentite(piece)}</span></div>
              {piece && <p className="muted">{piece.nom}</p>}
              {piece?.motif_identite && <p>{piece.motif_identite}</p>}
              {dossier.statut !== "Pré-étude validée" && !piece?.verifiee_le &&
                <AjouterPiece key={piece?.revision_identite ?? categorie} id={id} categorie={categorie}
                  libelle={piece ? "Remplacer la photo" : "Ajouter la photo"} />}
            </div>;
          })}
          <h3>Autres pièces</h3>
          {dossier.complement && <p>Message du courtier — {dossier.complement}</p>}
          {dossier.statut === "Complément demandé" && <AjouterPiece id={id} categorie="complement" libelle="Pièce complémentaire" />}
          {manquantes.length > 0 && <p className="muted">{manquantes.length === 1 ? "Une pièce requise manque." : `${manquantes.length} pièces requises manquent.`}</p>}
          {manquantes.map((categorie) => <AjouterPiece key={categorie} id={id} categorie={categorie} libelle={categoriesPieces[categorie]} />)}
          {manquantes.length === 0 && dossier.statut !== "Complément demandé" && <p>Aucune pièce en attente.</p>}
          {autresPieces.length > 0 && <ul className="reception">
            {autresPieces.map((piece) => <li key={piece.categorie}><strong>{categoriesPieces[piece.categorie] ?? "Pièce complémentaire"}</strong>
              <span>{piece.nom}</span></li>)}
          </ul>}
        </section>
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
