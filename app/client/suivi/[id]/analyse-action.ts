"use server";

import { DeclarationAuLieuAvis } from "@/lib/declaration";
import { exigerSuivi } from "@/lib/suivi-client";
import { exigerAccesDemo } from "@/lib/acces-demo";
import { lireActeurDemo } from "@/lib/acteur-demo";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { database } from "@/lib/db";
import { lirePiece } from "@/lib/pieces";
import { lecteurDossier, maxPagesLot } from "@/lib/ocr-dossier";
import { tailleDossier } from "@/lib/dossier";
import type { FichierLu } from "@/lib/lecture-dossier";
import { doubleLecturePages } from "@/lib/double-lecture";
import { operationsReleve } from "@/lib/lecture-credits";
import { lireConfigOllama } from "@/lib/ollama-config";

export async function analyserLot(id: string, form: FormData) {
  await exigerAccesDemo();
  await exigerSuivi(id);
  // Empêche agence / autre cabinet d’écrire une lecture documentaire hors périmètre.
  if ((await lireActeurDemo()).role !== "client") {
    return { erreur: "Dossier hors périmètre — dépôt / lecture refusé." };
  }
  const nom = String(form.get("titulaire") ?? "").trim();
  const annee = Number(form.get("annee"));
  const roleBrut = String(form.get("personneRole") ?? "emprunteur");
  const personneRole = roleBrut === "coemprunteur" || roleBrut === "commun" ? roleBrut : "emprunteur";
  const typeFichiers = [
    ["identite", "carte"],
    ["bulletin", "bulletins"],
    ["fiscal", "fiscal"],
    ["bail", "bail"],
    ["compromis", "compromis"],
    ["caf", "caf"],
    ["livret", "livret"],
    ["cadastre", "cadastre"],
    ["plan", "plan"],
    ["facture", "facture"],
    ["releve", "releve"],
    ["tableau", "tableau"],
    ["offre", "offre"],
  ] as const;
  const fichiers = typeFichiers.flatMap(([type, champ]) => form.getAll(champ).flatMap(
    (fichier) => fichier instanceof File && fichier.size ? [{ type, fichier }] : [],
  ));
  if (!/^[\p{L}\p{M} .’'-]{2,100}$/u.test(nom) || !Number.isInteger(annee) || annee < 2000 || annee > 2100) {
    return { erreur: "Renseigne le nom complet et l’année des bulletins à contrôler." };
  }
  const db = await database();
  if (!fichiers.length) {
    const { rows } = await db.query(
      `SELECT categorie, contenu, nom, media_type FROM justificatifs
       WHERE dossier_id = $1 AND personne_role = $2
         AND NOT EXISTS (SELECT 1 FROM fichiers_analyses f WHERE f.dossier_id = $1
           AND f.contenu_hash = justificatifs.contenu_hash)
       ORDER BY categorie LIMIT $3`, [id, personneRole, maxPagesLot + 1]);
    for (const piece of rows) {
      const cle = piece.categorie.replace(/^(co_|commun_)/, "");
      const type = cle.startsWith("bulletin_") ? "bulletin"
        : cle.startsWith("avis_") ? "fiscal"
        : cle.startsWith("identite_") ? "identite"
        : cle.includes("_releve_") ? "releve"
        : cle.startsWith("credit_") ? "tableau"
        : cle === "domicile" ? "facture" : null;
      if (type) fichiers.push({ type, fichier: new File([piece.contenu], piece.nom, { type: piece.media_type }) });
    }
  }
  if (!fichiers.length || fichiers.length > maxPagesLot || fichiers.reduce((a, b) => a + b.fichier.size, 0) > tailleDossier) {
    return {
      erreur: `Ajoute au moins un fichier, dans la limite de ${maxPagesLot} pages et 25 Mo par envoi. Découpe le dossier par type si besoin.`,
    };
  }
  const { rows: [dossier] } = await db.query(
    `SELECT d.statut, d.nom_emprunteur, d.nom_coemprunteur, l.nom, l.annee
     FROM dossiers d LEFT JOIN lots_documentaires l ON l.dossier_id = d.id
     WHERE d.id::text = $1`, [id],
  );
  if (!dossier || dossier.statut === "Pré-étude validée") return { erreur: "Ce dossier n’accepte plus de dépôt." };
  if (dossier.nom && (dossier.nom !== nom || dossier.annee !== annee)) {
    // Le lot foyer reste au nom de l’emprunteur ; on autorise le dépôt co si le nom lot est déjà fixé.
    if (personneRole !== "coemprunteur" || dossier.nom !== (dossier.nom_emprunteur || nom)) {
      if (personneRole !== "coemprunteur") {
        return { erreur: "Le titulaire et l’année de ce lot sont déjà définis." };
      }
    }
  }

  const lecteur = lecteurDossier();
  type FichierAnalyse = FichierLu & {
    media: string;
    contenu: Buffer;
    hash: string;
    contenuLecture: Buffer | null;
    mediaLecture: string | null;
    statutLecture: "lisible" | "converti" | "manuel";
    detailLecture: string | null;
  };
  const resultats: FichierAnalyse[] = [];
  let pagesRestantes = maxPagesLot;
  try {
    for (const { type, fichier } of fichiers) {
      const lu = await lirePiece(fichier, fichier.name);
      if ("erreur" in lu) return { erreur: lu.erreur };
      const { rows: doublon } = await db.query(
        "SELECT id FROM fichiers_analyses WHERE dossier_id::text = $1 AND contenu_hash = $2",
        [id, lu.hash],
      );
      if (doublon.length) {
        // JACQ-23 : même fichier deux fois ≠ nouvelle demande / doublon lot.
        continue;
      }
      const pageManuelle: FichierLu["pages"] = [{
        page: 1,
        methode: "PDF",
        titulaire: null,
        mois: null,
        netVerse: null,
        netAvantImpot: null,
        champsManquants: ["lecture_automatique"],
      }];
      let pages: FichierLu["pages"] = [];
      let statutLecture = lu.statutLecture;
      let detailLecture = lu.detailLecture;
      let contenuLecture = lu.contenuLecture;
      let mediaLecture = lu.mediaLecture;
      if (statutLecture !== "manuel" && contenuLecture && mediaLecture && pagesRestantes >= 1) {
        try {
          const textes = new Map<number, string>();
          pages = await lecteur.lire(
            contenuLecture, mediaLecture, pagesRestantes,
            (numero, texte) => { textes.set(numero, texte); },
            type,
          );
          const configOllama = lireConfigOllama();
          if (configOllama.active) {
            try {
              pages = await doubleLecturePages({ pages, textes, type, config: configOllama });
            } catch {
              for (const page of pages) page.doubleLecture = { iaEtat: "indisponible", champs: [] };
            }
          }
          if (type === "releve") {
            for (const page of pages) {
              page.operations = operationsReleve(textes.get(page.page) ?? "", page.page);
            }
          }
          pagesRestantes -= pages.length;
        } catch (error) {
          if (error instanceof DeclarationAuLieuAvis) detailLecture = "Déclaration 2042 détectée. Vérifier la pièce et demander l’avis d’imposition si nécessaire.";
          // Conversion/OCR impossible → conserver l’original avec statut manuel.
          pages = pageManuelle;
          statutLecture = "manuel";
          detailLecture = detailLecture ?? "Non lisible automatiquement, à traiter à la main";
          contenuLecture = null;
          mediaLecture = null;
        }
      } else {
        statutLecture = "manuel";
        detailLecture ??= "Lecture automatique incomplète. Contrôle manuel nécessaire.";
        pages = pageManuelle;
      }
      resultats.push({
        id: randomUUID(),
        nom: lu.nom,
        type,
        pages,
        media: lu.type,
        contenu: lu.contenu,
        hash: lu.hash,
        personneRole,
        contenuLecture,
        mediaLecture,
        statutLecture,
        detailLecture,
      });
    }
  } finally {
    await lecteur.fermer().catch(() => undefined);
  }
  if (!resultats.length) {
    return { erreur: "Ces fichiers sont déjà présents dans le dossier (doublon évité)." };
  }

  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const { rows: [courant] } = await client.query("SELECT statut FROM dossiers WHERE id::text = $1 FOR UPDATE", [id]);
    if (!courant || courant.statut === "Pré-étude validée") {
      await client.query("ROLLBACK");
      return { erreur: "Ce dossier n’accepte plus de dépôt." };
    }
    const nomLot = dossier.nom_emprunteur?.trim() || nom;
    await client.query("INSERT INTO lots_documentaires VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [id, nomLot, annee]);
    const { rows: [lot] } = await client.query("SELECT nom, annee FROM lots_documentaires WHERE dossier_id = $1", [id]);
    if (lot.annee !== annee) {
      await client.query("ROLLBACK");
      return { erreur: "L’année du lot a changé. Actualise le suivi." };
    }
    if (personneRole === "emprunteur" && lot.nom !== nom && lot.nom !== nomLot) {
      await client.query("ROLLBACK");
      return { erreur: "Le titulaire et l’année du lot ont changé. Actualise le suivi." };
    }
    for (const fichier of resultats) {
      await client.query(
        `INSERT INTO fichiers_analyses (
           id, dossier_id, type, nom, media_type, contenu, pages, personne_role, contenu_hash,
           statut_lecture, detail_lecture, contenu_lecture, media_type_lecture
         ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,$12,$13)`,
        [fichier.id, id, fichier.type, fichier.nom, fichier.media, fichier.contenu, JSON.stringify(fichier.pages),
          fichier.personneRole ?? "emprunteur", fichier.hash,
          fichier.statutLecture, fichier.detailLecture, fichier.contenuLecture, fichier.mediaLecture],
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
