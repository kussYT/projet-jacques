"use server";

import { exigerAccesDemo } from "@/lib/acces-demo";

import { randomUUID } from "node:crypto";
import { database } from "@/lib/db";
import { biens, categoriesPieces, dateParis, justificatifs, pieceCDI, situations, tailleDossier } from "@/lib/dossier";

import { facesIdentite } from "@/lib/identite";
import { lirePiece } from "@/lib/pieces";

export async function deposer(form: FormData) {
  await exigerAccesDemo();
  if (form.get("confirmation") !== "on") return { erreur: "Confirme que le dossier est fictif." };
  const nom = String(form.get("nom") ?? "").trim();
  const typeBien = String(form.get("typeBien") ?? "");
  const situation = String(form.get("situation") ?? "");
  const avecCoemprunteur = form.get("coemprunteur") === "on";
  const situationCoemprunteur = avecCoemprunteur ? String(form.get("situationCoemprunteur") ?? "") : null;
  const revenuCoemprunteur = avecCoemprunteur ? Number(form.get("revenuCoemprunteur")) : 0;
  const valeurs = ["prix", "apport", "duree", "taux", "revenu", "charges"].map((champ) =>
    String(form.get(champ) ?? "").trim(),
  );
  const [prix, apport, duree, taux, revenu, charges] = valeurs.map(Number);
  if (!nom || nom.length > 100 || valeurs.some((valeur) => !valeur)
    || [prix, apport, duree, revenu, charges, revenuCoemprunteur].some((valeur) => !Number.isInteger(valeur) || valeur < 0 || valeur > 100000000)
    || prix < 1 || apport > prix || duree < 1 || duree > 30 || revenu + revenuCoemprunteur < 1
    || !Number.isFinite(taux) || taux < 0 || taux > 30
    || !Object.hasOwn(biens, typeBien) || !Object.hasOwn(situations, situation)
    || (avecCoemprunteur && (!situationCoemprunteur || !Object.hasOwn(situations, situationCoemprunteur)
      || !String(form.get("revenuCoemprunteur") ?? "").trim()))) {
    return { erreur: "Vérifie les informations du projet et les revenus déclarés." };
  }

  const reference = dateParis();
  const debut = situation === "cdi" ? String(form.get("debutCDI") ?? "") : null;
  const debutCo = situationCoemprunteur === "cdi" ? String(form.get("debutCDICo") ?? "") : null;
  const piece = debut && pieceCDI(debut, false, reference);
  const pieceCo = debutCo && pieceCDI(debutCo, true, reference);
  if ((situation === "cdi" && !piece) || (situationCoemprunteur === "cdi" && !pieceCo)) {
    return { erreur: "Renseigne une date valide pour chaque début de CDI." };
  }
  const requises = [piece, pieceCo].filter((categorie): categorie is NonNullable<typeof categorie> => Boolean(categorie));
  const autorisees = [...Object.keys(justificatifs), ...Object.keys(facesIdentite), ...requises];
  const fichiers = autorisees.flatMap((categorie) => {
    const libelle = categoriesPieces[categorie];
    const fichier = form.get(categorie);
    return fichier instanceof File && fichier.name && fichier.size ? [{ categorie, libelle, fichier }] : [];
  });
  if (fichiers.reduce((total, { fichier }) => total + fichier.size, 0) > tailleDossier) {
    return { erreur: "Les pièces jointes dépassent 25 Mo au total." };
  }

  const pieces = [];
  for (const { categorie, libelle, fichier } of fichiers) {
    const piece = await lirePiece(fichier, libelle, categorie);
    if ("erreur" in piece) return { erreur: piece.erreur };
    pieces.push({ categorie, ...piece });
  }

  const id = randomUUID();
  const db = await database();
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO dossiers (id, nom, prix, apport, duree, taux, revenu, charges, bulletin_demo,
                              type_bien, situation, situation_coemprunteur, revenu_coemprunteur, debut_cdi, debut_cdi_co, pieces_requises)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
      [id, nom, prix, apport, duree, taux, revenu, charges, form.get("bulletin") === "on",
        typeBien, situation, situationCoemprunteur, revenuCoemprunteur, debut, debutCo, requises],
    );
    for (const piece of pieces) {
      await client.query(
        "INSERT INTO justificatifs (dossier_id, categorie, nom, media_type, contenu, motif_identite, revision_identite) VALUES ($1,$2,$3,$4,$5,$6,$7)",
        [id, piece.categorie, piece.nom, piece.type, piece.contenu, piece.motif, piece.revision],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return { id };
}
