"use server";

import { exigerAccesDemo } from "@/lib/acces-demo";
import { dossierPourFichierAnalyse, pieceInterdite } from "@/lib/acces-pieces";
import { lireActeurDemo } from "@/lib/acteur-demo";

import { revalidatePath } from "next/cache";
import { database } from "@/lib/db";
import { interpreterPageDocumentaire, signalInterpretation } from "@/lib/interpretation-documentaire";
import { comparerNet, lireNet } from "@/lib/net-verifie";
import { resoudreDecisionRevue } from "@/lib/decision-revue";
import { lecteurDossier, maxPagesLot } from "@/lib/ocr-dossier";

export async function revoirNet(id: string, page: number, version: string, formulaire: FormData) {
  await exigerAccesDemo();
  const decision = formulaire.get("decision");
  if (decision !== "confirmer" && decision !== "corriger" && decision !== "illisible") return;

  const meta = await dossierPourFichierAnalyse(id);
  if (!meta || pieceInterdite(await lireActeurDemo(), meta)) return;

  const db = await database();
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const { rows: [fichier] } = await client.query(
      "SELECT pages FROM fichiers_analyses WHERE id::text = $1 AND type = 'bulletin' FOR UPDATE", [id],
    );
    const source = fichier?.pages.find((element: { page: number }) => element.page === page);
    if (!source || JSON.stringify(source.interpretation ?? null) !== version) {
      await client.query("ROLLBACK");
      return;
    }
    const { montant, citation } = resoudreDecisionRevue({
      decision,
      interpretation: source.interpretation,
      montantSaisi: String(formulaire.get("montant") ?? ""),
      citationSaisie: String(formulaire.get("citation") ?? ""),
    });
    if (decision !== "illisible" && (montant === null || !citation || citation.length > 300)) {
      throw new Error("Indiquez le montant en euros et la ligne source.");
    }

    await client.query(
      `INSERT INTO revues_net (fichier_id, page, decision, proposition, modele, montant_centimes, citation)
       VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7)`,
      [id, page, decision, JSON.stringify(source.interpretation ?? null), source.modeleInterpretation ?? null, montant, citation],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  revalidatePath("/courtier");
}

export async function rejouerRevueNet(id: string) {
  await exigerAccesDemo();
  const modele = process.env.OLLAMA_MODELE_DOCUMENTS?.trim();
  if (!modele || /cloud/i.test(modele) || !/^\d+$/.test(id)) return;
  const db = await database();
  const { rows: [revue] } = await db.query(
    `SELECT r.page, r.montant_centimes, f.id AS fichier_id, f.contenu, f.media_type,
            f.contenu_lecture, f.media_type_lecture, f.statut_lecture
     FROM revues_net r
     JOIN fichiers_analyses f ON f.id = r.fichier_id WHERE r.id = $1`, [id],
  );
  if (!revue || revue.statut_lecture === "manuel") return;
  const meta = await dossierPourFichierAnalyse(String(revue.fichier_id));
  if (!meta || pieceInterdite(await lireActeurDemo(), meta)) return;

  const lecteur = lecteurDossier();
  let texte = "";
  const media = revue.media_type_lecture || revue.media_type;
  const contenu = revue.contenu_lecture || revue.contenu;
  try {
    await lecteur.lire(contenu, media, maxPagesLot, (numero, contenuPage) => {
      if (numero === revue.page) texte = contenuPage;
    });
  } finally {
    await lecteur.fermer().catch(() => undefined);
  }
  const resultat = await interpreterPageDocumentaire(texte, modele, signalInterpretation());
  const verdict = resultat.etat === "indisponible" ? "a_verifier"
    : comparerNet(revue.montant_centimes, lireNet(resultat)?.montant ?? null);
  await db.query(
    "UPDATE revues_net SET verdict_relecture = $2, modele_relecture = $3, moment_relecture = now() WHERE id = $1",
    [id, verdict, modele],
  );
  revalidatePath("/courtier");
}
