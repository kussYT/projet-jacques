/**
 * Contrôle serveur des téléchargements pièces (JACQ-44 / 45).
 */
import { acteurDepuisEnteteCookie, type ActeurDemo } from "./acteur-demo";
import { contexteDepuisActeur } from "./cabinets";
import { autoriser, motifRefus } from "./droits";
import { database } from "./db";

export async function dossierPourFichierAnalyse(fichierId: string) {
  const db = await database();
  const { rows } = await db.query(
    `SELECT d.id, d.cabinet_id, d.cabinet_destinataire, d.agence_id
     FROM fichiers_analyses f
     JOIN dossiers d ON d.id = f.dossier_id
     WHERE f.id::text = $1`,
    [fichierId],
  );
  return rows[0] ?? null;
}

export async function dossierParId(dossierId: string) {
  const db = await database();
  const { rows } = await db.query(
    `SELECT id, cabinet_id, cabinet_destinataire, agence_id FROM dossiers WHERE id::text = $1`,
    [dossierId],
  );
  return rows[0] ?? null;
}

/** True si l’acteur ne peut pas lire la pièce (agence, autre cabinet, révoqué). */
export function pieceInterdite(
  acteur: ActeurDemo,
  dossier: { cabinet_id: string | null; cabinet_destinataire: string | null; agence_id: string | null },
): boolean {
  // Point d’arrêt agence / révocation même sur dossiers legacy sans cabinet_id.
  if (acteur.role === "agence" || acteur.revoque) return true;

  const cabinetId = dossier.cabinet_id || dossier.cabinet_destinataire;
  // Dossiers antérieurs Phase 5 (sans cabinet) : courtier/client démo conservés.
  if (!cabinetId) return false;

  const ctx = contexteDepuisActeur(acteur, {
    cabinetId,
    agenceId: dossier.agence_id,
  }, { estProprietaireClient: acteur.role === "client" });
  return !autoriser(ctx, "lire_piece");
}

export function refuserPieceSiBesoin(
  acteur: ActeurDemo,
  dossier: { cabinet_id: string | null; cabinet_destinataire: string | null; agence_id: string | null },
) {
  if (!pieceInterdite(acteur, dossier)) return null;

  const cabinetId = dossier.cabinet_id || dossier.cabinet_destinataire;
  const ctx = contexteDepuisActeur(acteur, {
    cabinetId,
    agenceId: dossier.agence_id,
  }, { estProprietaireClient: acteur.role === "client" });
  return Response.json(
    { erreur: motifRefus(ctx, "lire_piece") || "Pièce non autorisée." },
    { status: 403, headers: { "Cache-Control": "private, no-store" } },
  );
}

export function acteurDepuisRequete(request: Request): ActeurDemo {
  return acteurDepuisEnteteCookie(request.headers.get("cookie"));
}
