import { database } from "./db";
import type { DemandePiecePret, EcheanceDossier, PretEncours } from "./prets";
import type { VersionSimulation, HypothesesSimulation, ResultatSimulation } from "./simulation";
import type { ValeurCompromis } from "./compromis";

export async function pretsDuDossier(dossierId: string): Promise<PretEncours[]> {
  const db = await database();
  const { rows } = await db.query(
    `SELECT id, dossier_id, code, libelle, creancier, mensualite_centimes, capital_restant_centimes,
            reference_offre, tableau_recu, fichier_tableau_id
     FROM prets_encours WHERE dossier_id::text = $1 ORDER BY code`,
    [dossierId],
  );
  return rows.map((r) => ({
    id: r.id,
    dossierId: r.dossier_id,
    code: r.code,
    libelle: r.libelle,
    creancier: r.creancier,
    mensualiteCentimes: r.mensualite_centimes,
    capitalRestantCentimes: r.capital_restant_centimes,
    referenceOffre: r.reference_offre,
    tableauRecu: r.tableau_recu,
    fichierTableauId: r.fichier_tableau_id,
  }));
}

export async function echeancesDuDossier(dossierId: string): Promise<EcheanceDossier[]> {
  const db = await database();
  const { rows } = await db.query(
    `SELECT id, dossier_id, pret_id, date::text, montant_centimes, libelle, qualite, page,
            fichier_id, statut, faux_positif_possible, alerte_ambiguite
     FROM echeances_releve WHERE dossier_id::text = $1
     ORDER BY date NULLS LAST, page, libelle`,
    [dossierId],
  );
  return rows.map((r) => ({
    id: r.id,
    dossierId: r.dossier_id,
    pretId: r.pret_id,
    date: r.date,
    montantCentimes: r.montant_centimes,
    libelle: r.libelle,
    qualite: r.qualite,
    page: r.page,
    fichierId: r.fichier_id,
    statut: r.statut,
    fauxPositifPossible: r.faux_positif_possible,
    alerteAmbiguite: r.alerte_ambiguite,
  }));
}

export async function demandesPiecesPret(dossierId: string): Promise<DemandePiecePret[]> {
  const db = await database();
  const { rows } = await db.query(
    `SELECT id, dossier_id, pret_id, type_piece, statut, detail
     FROM demandes_pieces_pret WHERE dossier_id::text = $1 ORDER BY cree_le`,
    [dossierId],
  );
  return rows.map((r) => ({
    id: r.id,
    dossierId: r.dossier_id,
    pretId: r.pret_id,
    typePiece: r.type_piece,
    statut: r.statut,
    detail: r.detail,
  }));
}

export async function commissionsDuDossier(dossierId: string) {
  const db = await database();
  const { rows } = await db.query(
    `SELECT id, date::text, montant_centimes, libelle, variante, page, fichier_id, decision_courtier
     FROM commissions_intervention WHERE dossier_id::text = $1 ORDER BY date NULLS LAST, page`,
    [dossierId],
  );
  return rows;
}

export async function compromisDuDossier(dossierId: string): Promise<(ValeurCompromis & { fichierId: string | null })[]> {
  const db = await database();
  const { rows } = await db.query(
    `SELECT champ, valeur, page, citation, illisible, fichier_id
     FROM compromis_champs WHERE dossier_id::text = $1 ORDER BY champ`,
    [dossierId],
  );
  return rows.map((r) => ({
    champ: r.champ,
    valeur: r.valeur,
    page: r.page,
    citation: r.citation,
    illisible: r.illisible,
    fichierId: r.fichier_id,
  }));
}

export async function simulationsDuDossier(dossierId: string): Promise<VersionSimulation[]> {
  const db = await database();
  const { rows } = await db.query(
    `SELECT id, dossier_id, numero, label, hypotheses, resultat, auteur, cree_le
     FROM simulations WHERE dossier_id::text = $1 ORDER BY numero`,
    [dossierId],
  );
  return rows.map((r) => ({
    id: r.id,
    dossierId: r.dossier_id,
    numero: r.numero,
    label: r.label,
    hypotheses: r.hypotheses as HypothesesSimulation,
    resultat: r.resultat as ResultatSimulation,
    auteur: r.auteur,
    creeLe: new Date(r.cree_le).toISOString(),
  }));
}
