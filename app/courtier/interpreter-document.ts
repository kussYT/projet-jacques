"use server";

import { exigerAccesDemo } from "@/lib/acces-demo";

import { revalidatePath } from "next/cache";
import { database } from "@/lib/db";
import {
  interpreterPageDocumentaire,
  signalInterpretation,
  type Interpretation,
} from "@/lib/interpretation-documentaire";
import { lecteurDossier, maxPagesLot } from "@/lib/ocr-dossier";

export async function interpreterDocument(id: string) {
  await exigerAccesDemo();
  const modele = process.env.OLLAMA_MODELE_DOCUMENTS?.trim();
  if (!modele || /cloud/i.test(modele) || !/^[0-9a-f-]{36}$/i.test(id)) return;
  const db = await database();
  const { rows: [fichier] } = await db.query(
    "SELECT contenu, media_type FROM fichiers_analyses WHERE id::text = $1", [id],
  );
  if (!fichier) return;

  // Pages déjà tranchées par un humain : ne pas relancer ni écraser (JACQ-31).
  const { rows: protegees } = await db.query<{ page: number }>(
    `SELECT DISTINCT page FROM revues_net WHERE fichier_id::text = $1
     AND decision IN ('confirmer', 'corriger', 'illisible')`, [id],
  );
  const pagesHumaines = new Set(protegees.map((ligne) => ligne.page));

  const lecteur = lecteurDossier();
  const textes = new Map<number, string>();
  const interpretations: Record<number, Interpretation> = {};
  try {
    await lecteur.lire(fichier.contenu, fichier.media_type, maxPagesLot,
      (numero, texte) => {
        if (!pagesHumaines.has(numero)) textes.set(numero, texte);
      });
    for (const [numero, texte] of textes) {
      // Un signal par page : cold start ~60 s ne doit pas consommer le budget des suivantes.
      interpretations[numero] = await interpreterPageDocumentaire(
        texte, modele, signalInterpretation(),
      );
    }
  } catch {
    textes.clear();
  } finally {
    await lecteur.fermer().catch(() => undefined);
  }

  await db.query(
    `UPDATE fichiers_analyses SET pages = (
       SELECT jsonb_agg(CASE
         WHEN (page->>'page')::int = ANY($4::int[]) THEN page
         WHEN $2::jsonb -> (page ->> 'page') ->> 'etat' = 'lu' THEN
           page || jsonb_build_object('interpretation', $2::jsonb -> (page ->> 'page'), 'modeleInterpretation', $3::text)
         WHEN page -> 'interpretation' ->> 'etat' = 'lu' THEN page
         ELSE page || jsonb_build_object('interpretation', COALESCE(
           $2::jsonb -> (page ->> 'page'), '{"etat":"indisponible"}'::jsonb), 'modeleInterpretation', $3::text)
         END ORDER BY ordre)
       FROM jsonb_array_elements(pages) WITH ORDINALITY AS p(page, ordre)
     ) WHERE id::text = $1`,
    [id, JSON.stringify(interpretations), modele, [...pagesHumaines]],
  );
  revalidatePath("/courtier");
}
