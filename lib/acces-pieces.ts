/**
 * Contrôle serveur des téléchargements / lectures pièces (JACQ-44 / 45).
 * Routes HTTP + server actions (Ollama / double lecture inclus).
 */
import { acteurDepuisEnteteCookie, lireActeurDemo, type ActeurDemo } from "./acteur-demo";
import { contexteDepuisActeur } from "./cabinets";
import { autoriser, motifRefus, type ActionAcces } from "./droits";
import { database } from "./db";

export type MetaDossierCabinet = {
  id?: string;
  cabinet_id: string | null;
  cabinet_destinataire: string | null;
  agence_id: string | null;
};

export async function dossierPourFichierAnalyse(fichierId: string) {
  const db = await database();
  const { rows } = await db.query(
    `SELECT d.id, d.cabinet_id, d.cabinet_destinataire, d.agence_id
     FROM fichiers_analyses f
     JOIN dossiers d ON d.id = f.dossier_id
     WHERE f.id::text = $1`,
    [fichierId],
  );
  return (rows[0] as MetaDossierCabinet | undefined) ?? null;
}

export async function dossierParId(dossierId: string) {
  const db = await database();
  const { rows } = await db.query(
    `SELECT id, cabinet_id, cabinet_destinataire, agence_id FROM dossiers WHERE id::text = $1`,
    [dossierId],
  );
  return (rows[0] as MetaDossierCabinet | undefined) ?? null;
}

export async function dossierPourRevueNet(revueId: string) {
  const db = await database();
  const { rows } = await db.query(
    `SELECT d.id, d.cabinet_id, d.cabinet_destinataire, d.agence_id
     FROM revues_net r
     JOIN fichiers_analyses f ON f.id = r.fichier_id
     JOIN dossiers d ON d.id = f.dossier_id
     WHERE r.id::text = $1`,
    [revueId],
  );
  return (rows[0] as MetaDossierCabinet | undefined) ?? null;
}

/** Autorisation pure (routes + actions). */
export function autoriserPieceOuAction(
  acteur: ActeurDemo,
  dossier: MetaDossierCabinet,
  action: ActionAcces = "lire_piece",
): boolean {
  // Point d’arrêt agence / révocation même sur dossiers legacy sans cabinet_id.
  if (acteur.role === "agence" || acteur.revoque) return false;

  const cabinetId = dossier.cabinet_id || dossier.cabinet_destinataire;
  // Dossiers antérieurs Phase 5 (sans cabinet) : courtier/client démo conservés.
  if (!cabinetId) {
    return acteur.role === "client" || acteur.role === "courtier"
      || acteur.role === "responsable" || acteur.role === "collaborateur";
  }

  const ctx = contexteDepuisActeur(acteur, {
    cabinetId,
    agenceId: dossier.agence_id,
  }, { estProprietaireClient: acteur.role === "client" });
  return autoriser(ctx, action);
}

export function refuserPieceSiBesoin(
  acteur: ActeurDemo,
  dossier: MetaDossierCabinet,
) {
  if (autoriserPieceOuAction(acteur, dossier, "lire_piece")) return null;
  const ctx = contexteDepuisActeur(acteur, {
    cabinetId: dossier.cabinet_id || dossier.cabinet_destinataire,
    agenceId: dossier.agence_id,
  }, { estProprietaireClient: acteur.role === "client" });
  return Response.json(
    { erreur: motifRefus(ctx, "lire_piece") || "Pièce non autorisée." },
    { status: 403, headers: { "Cache-Control": "private, no-store" } },
  );
}

/** Pour server actions : lit le cookie acteur et refuse silencieusement (return false). */
export async function exigerDroitFichier(
  fichierId: string,
  action: ActionAcces = "lire_piece",
): Promise<boolean> {
  const acteur = await lireActeurDemo();
  const meta = await dossierPourFichierAnalyse(fichierId);
  if (!meta) return false;
  return autoriserPieceOuAction(acteur, meta, action);
}

export async function exigerDroitDossier(
  dossierId: string,
  action: ActionAcces = "lire_dossier",
): Promise<boolean> {
  const acteur = await lireActeurDemo();
  const meta = await dossierParId(dossierId);
  if (!meta) return false;
  return autoriserPieceOuAction(acteur, meta, action);
}

export async function exigerDroitRevue(
  revueId: string,
  action: ActionAcces = "lire_piece",
): Promise<boolean> {
  const acteur = await lireActeurDemo();
  const meta = await dossierPourRevueNet(revueId);
  if (!meta) return false;
  return autoriserPieceOuAction(acteur, meta, action);
}

export function acteurDepuisRequete(request: Request): ActeurDemo {
  return acteurDepuisEnteteCookie(request.headers.get("cookie"));
}
