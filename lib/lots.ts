import type { RevueNet } from "./net-verifie";
import { database } from "./db";
import type { FichierLu, LotLu } from "./lecture-dossier";

export async function lotDocumentaire(id: string): Promise<LotLu | null> {
  const db = await database();
  const { rows } = await db.query(
    `SELECT l.nom AS titulaire, l.annee, d.nom_coemprunteur,
            f.id, f.type, f.nom, f.pages, f.personne_role, f.statut_lecture, f.detail_lecture
     FROM lots_documentaires l
     JOIN dossiers d ON d.id = l.dossier_id
     LEFT JOIN fichiers_analyses f ON f.dossier_id = l.dossier_id
     WHERE l.dossier_id::text = $1 ORDER BY f.personne_role, f.nom, f.id`, [id],
  );
  if (!rows.length) return null;
  const fichiers: FichierLu[] = rows.filter((ligne) => ligne.id).map((
    { id, type, nom, pages, personne_role, statut_lecture, detail_lecture },
  ) => ({
    id,
    type,
    nom,
    pages,
    personneRole: personne_role ?? "emprunteur",
    statutLecture: statut_lecture ?? "lisible",
    detailLecture: detail_lecture ?? null,
  }));
  return {
    nom: rows[0].titulaire,
    annee: rows[0].annee,
    nomCoemprunteur: rows[0].nom_coemprunteur,
    fichiers,
  };
}

export async function revuesNet(id: string): Promise<RevueNet[]> {
  const db = await database();
  const { rows } = await db.query<RevueNet>(
    `SELECT r.id, r.fichier_id, r.page, r.montant_centimes, r.citation, r.verdict_relecture
     FROM revues_net r JOIN fichiers_analyses f ON f.id = r.fichier_id
     WHERE f.dossier_id::text = $1 ORDER BY r.id DESC`, [id],
  );
  return rows;
}
