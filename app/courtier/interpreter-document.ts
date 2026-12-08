"use server";

import { exigerAccesDemo } from "@/lib/acces-demo";
import { dossierPourFichierAnalyse, pieceInterdite } from "@/lib/acces-pieces";
import { lireActeurDemo } from "@/lib/acteur-demo";

import { revalidatePath } from "next/cache";
import { database } from "@/lib/db";
import {
  interpreterPageDocumentaire,
  signalInterpretation,
  type Interpretation,
} from "@/lib/interpretation-documentaire";
import { lecteurDossier, maxPagesLot } from "@/lib/ocr-dossier";
import { doubleLecturePages } from "@/lib/double-lecture";
import { lireConfigOllama } from "@/lib/ollama-config";
import type { PageLue, TypePieceAnalyse } from "@/lib/lecture-dossier";
import type { Interpretation as InterpretationPage } from "@/lib/interpretation-documentaire";

type PageStockee = PageLue & {
  interpretation?: InterpretationPage | null;
  modeleInterpretation?: string;
};

export async function interpreterDocument(id: string) {
  await exigerAccesDemo();
  const modele = process.env.OLLAMA_MODELE_DOCUMENTS?.trim();
  if (!modele || /cloud/i.test(modele) || !/^[0-9a-f-]{36}$/i.test(id)) return;

  const meta = await dossierPourFichierAnalyse(id);
  if (!meta) return;
  if (pieceInterdite(await lireActeurDemo(), meta)) return;

  const db = await database();
  const { rows: [fichier] } = await db.query(
    `SELECT contenu, media_type, type, pages, statut_lecture,
            contenu_lecture, media_type_lecture
     FROM fichiers_analyses WHERE id::text = $1`, [id],
  );
  if (!fichier) return;
  if (fichier.statut_lecture === "manuel") return;

  // Pages déjà tranchées par un humain : ne pas relancer ni écraser (JACQ-31).
  const { rows: protegees } = await db.query<{ page: number }>(
    `SELECT DISTINCT page FROM revues_net WHERE fichier_id::text = $1
     AND decision IN ('confirmer', 'corriger', 'illisible')`, [id],
  );
  const pagesHumaines = new Set(protegees.map((ligne) => ligne.page));

  const lecteur = lecteurDossier();
  const textes = new Map<number, string>();
  const typePiece = fichier.type as TypePieceAnalyse;
  const pagesScript = (Array.isArray(fichier.pages) ? fichier.pages : []) as PageStockee[];
  const mediaLecture = fichier.media_type_lecture || fichier.media_type;
  const contenuLecture = fichier.contenu_lecture || fichier.contenu;

  try {
    await lecteur.lire(contenuLecture, mediaLecture, maxPagesLot,
      (numero, texte) => {
        if (!pagesHumaines.has(numero)) textes.set(numero, texte);
      }, typePiece);

    const config = lireConfigOllama();
    let pagesMaj: PageStockee[] = pagesScript;
    if (config.active && textes.size) {
      const bases = pagesScript.filter((p) => textes.has(p.page));
      const reconciliees = await doubleLecturePages({
        pages: bases,
        textes,
        type: typePiece,
        config,
      });
      const parPage = new Map(reconciliees.map((p) => [p.page, p]));
      pagesMaj = pagesScript.map((p) =>
        pagesHumaines.has(p.page) ? p : (parPage.get(p.page) ?? p),
      );
    }

    const interpretations: Record<number, Interpretation> = {};
    for (const [numero, texte] of textes) {
      interpretations[numero] = await interpreterPageDocumentaire(
        texte, modele, signalInterpretation(),
      );
    }

    const pagesFinales: PageStockee[] = pagesMaj.map((page) => {
      if (pagesHumaines.has(page.page)) return page;
      const interpretation = interpretations[page.page];
      if (!interpretation) {
        return {
          ...page,
          interpretation: page.interpretation ?? { etat: "indisponible" as const },
          modeleInterpretation: modele,
        };
      }
      if (interpretation.etat === "lu") {
        return { ...page, interpretation, modeleInterpretation: modele };
      }
      if (page.interpretation?.etat === "lu") {
        return page;
      }
      return { ...page, interpretation, modeleInterpretation: modele };
    });

    await db.query(
      "UPDATE fichiers_analyses SET pages = $2::jsonb WHERE id::text = $1",
      [id, JSON.stringify(pagesFinales)],
    );
  } catch {
    textes.clear();
  } finally {
    await lecteur.fermer().catch(() => undefined);
  }

  revalidatePath("/courtier");
}
