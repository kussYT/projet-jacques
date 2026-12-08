"use server";

import { exigerAccesDemo } from "@/lib/acces-demo";
import { exigerDroitDossier } from "@/lib/acces-pieces";

import { revalidatePath } from "next/cache";
import { database } from "@/lib/db";
import { categoriesPieces } from "@/lib/dossier";
import { estFaceIdentite } from "@/lib/identite";
import { lirePiece } from "@/lib/pieces";

export async function envoyerPiece(id: string, categorie: string, form: FormData) {
  await exigerAccesDemo();
  if (!(await exigerDroitDossier(id, "envoi"))) {
    return { erreur: "Dossier hors périmètre — envoi refusé." };
  }
  const fichier = form.get(categorie);
  if (!(fichier instanceof File) || !fichier.name || !fichier.size) return { erreur: "Choisis une pièce fictive." };
  const piece = await lirePiece(fichier, categoriesPieces[categorie] ?? "Pièce jointe", categorie);
  if ("erreur" in piece) return { erreur: piece.erreur };

  const db = await database();
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const { rows: [dossier] } = await client.query(
      "SELECT statut, pieces_requises FROM dossiers WHERE id::text = $1 FOR UPDATE", [id],
    );
    const complement = categorie === "complement";
    const identite = estFaceIdentite(categorie);
    if (!dossier || dossier.statut === "Pré-étude validée"
      || (complement ? dossier.statut !== "Complément demandé" : !identite && !dossier.pieces_requises.includes(categorie))) {
      await client.query("ROLLBACK");
      return { erreur: "Ce dépôt n’est plus attendu. Actualise le suivi du dossier." };
    }
    const { rows: [demande] } = complement
      ? await client.query("SELECT id FROM dossier_evenements WHERE dossier_id = $1 AND type = 'demande' ORDER BY id DESC LIMIT 1", [id])
      : { rows: [] };
    const cle = complement ? `complement_${demande?.id ?? "initial"}` : categorie;
    if (piece.hash) {
      const { rows: deja } = await client.query(
        "SELECT categorie FROM justificatifs WHERE dossier_id = $1 AND contenu_hash = $2",
        [id, piece.hash],
      );
      if (deja.length) {
        await client.query("ROLLBACK");
        return { ok: true }; // JACQ-23 : même fichier ≠ nouvelle demande
      }
    }
    const { rowCount } = await client.query(
      `INSERT INTO justificatifs (dossier_id, categorie, nom, media_type, contenu, motif_identite, revision_identite, motif_lisibilite, contenu_hash, statut_lecture, detail_lecture)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (dossier_id, categorie) ${identite
         ? "DO UPDATE SET nom = EXCLUDED.nom, media_type = EXCLUDED.media_type, contenu = EXCLUDED.contenu, motif_identite = EXCLUDED.motif_identite, revision_identite = EXCLUDED.revision_identite, motif_lisibilite = EXCLUDED.motif_lisibilite, contenu_hash = EXCLUDED.contenu_hash, statut_lecture = EXCLUDED.statut_lecture, detail_lecture = EXCLUDED.detail_lecture WHERE justificatifs.verifiee_le IS NULL"
         : "DO NOTHING"}`,
      [id, cle, piece.nom, piece.type, piece.contenu, piece.motif, piece.revision, piece.motifLisibilite ?? null, piece.hash,
        piece.statutLecture, piece.detailLecture],
    );
    if (identite && !rowCount) {
      await client.query("ROLLBACK");
      return { erreur: "Cette face a déjà été vérifiée. Le courtier peut demander un nouveau dépôt." };
    }
    if (rowCount) {
      if (complement) {
        await client.query("UPDATE dossiers SET statut = 'Complément reçu', complement = NULL WHERE id = $1", [id]);
      }
      await client.query(
        "INSERT INTO dossier_evenements(dossier_id, type, detail) VALUES ($1, 'piece', $2)", [id, categoriesPieces[categorie]],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  revalidatePath("/courtier");
  revalidatePath(`/client/suivi/${id}`);
  return { ok: true };
}
