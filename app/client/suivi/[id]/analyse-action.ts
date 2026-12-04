"use server";

import { exigerAccesDemo } from "@/lib/acces-demo";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { database } from "@/lib/db";
import { lirePiece } from "@/lib/pieces";
import { lecteurDossier, maxPagesLot } from "@/lib/ocr-dossier";
import { tailleDossier } from "@/lib/dossier";
import type { FichierLu } from "@/lib/lecture-dossier";

export async function analyserLot(id: string, form: FormData) {
  await exigerAccesDemo();
  const nom = String(form.get("titulaire") ?? "").trim();
  const annee = Number(form.get("annee"));
  const typeFichiers = [["identite", "carte"], ["bulletin", "bulletins"], ["fiscal", "fiscal"]] as const;
  const fichiers = typeFichiers.flatMap(([type, champ]) => form.getAll(champ).flatMap(
    (fichier) => fichier instanceof File && fichier.size ? [{ type, fichier }] : [],
  ));
  if (!/^[\p{L}\p{M} .’'-]{2,100}$/u.test(nom) || !Number.isInteger(annee) || annee < 2000 || annee > 2100) {
    return { erreur: "Renseigne le nom complet et l’année des bulletins à contrôler." };
  }
  if (!fichiers.length || fichiers.length > maxPagesLot || fichiers.reduce((a, b) => a + b.fichier.size, 0) > tailleDossier) {
    return { erreur: "Ajoute au moins un fichier, dans la limite de 18 pages et 25 Mo par envoi." };
  }
  const db = await database();
  const { rows: [dossier] } = await db.query(
    `SELECT d.statut, l.nom, l.annee FROM dossiers d LEFT JOIN lots_documentaires l ON l.dossier_id = d.id
     WHERE d.id::text = $1`, [id],
  );
  if (!dossier || dossier.statut === "Pré-étude validée") return { erreur: "Ce dossier n’accepte plus de dépôt." };
  if (dossier.nom && (dossier.nom !== nom || dossier.annee !== annee)) {
    return { erreur: "Le titulaire et l’année de ce lot sont déjà définis." };
  }

  const lecteur = lecteurDossier();
  const resultats: (FichierLu & { media: string; contenu: Buffer })[] = [];
  let pagesRestantes = maxPagesLot;
  try {
    for (const { type, fichier } of fichiers) {
      const lu = await lirePiece(fichier, fichier.name);
      if ("erreur" in lu) return { erreur: lu.erreur };
      try {
        const pages = await lecteur.lire(lu.contenu, lu.type, pagesRestantes);
        pagesRestantes -= pages.length;
        resultats.push({ id: randomUUID(), nom: lu.nom, type, pages, media: lu.type, contenu: lu.contenu });
      } catch {
        return { erreur: `${lu.nom} — lecture impossible. Vérifie que le fichier s’ouvre et envoie au plus 18 pages à la fois.` };
      }
    }
  } finally {
    await lecteur.fermer().catch(() => undefined);
  }

  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const { rows: [courant] } = await client.query("SELECT statut FROM dossiers WHERE id::text = $1 FOR UPDATE", [id]);
    if (!courant || courant.statut === "Pré-étude validée") {
      await client.query("ROLLBACK");
      return { erreur: "Ce dossier n’accepte plus de dépôt." };
    }
    await client.query("INSERT INTO lots_documentaires VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [id, nom, annee]);
    const { rows: [lot] } = await client.query("SELECT nom, annee FROM lots_documentaires WHERE dossier_id = $1", [id]);
    if (lot.nom !== nom || lot.annee !== annee) {
      await client.query("ROLLBACK");
      return { erreur: "Le titulaire et l’année du lot ont changé. Actualise le suivi." };
    }
    for (const fichier of resultats) {
      await client.query(
        "INSERT INTO fichiers_analyses VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)",
        [fichier.id, id, fichier.type, fichier.nom, fichier.media, fichier.contenu, JSON.stringify(fichier.pages)],
      );
    }
    await client.query(
      "INSERT INTO dossier_evenements(dossier_id, type, detail) VALUES ($1, 'analyse', $2)",
      [id, `${resultats.length} fichier(s) analysé(s), ${maxPagesLot - pagesRestantes} page(s).`],
    );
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
