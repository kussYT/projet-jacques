"use server";

import { revalidatePath } from "next/cache";
import { exigerAccesDemo } from "@/lib/acces-demo";
import { exigerDroitFichier } from "@/lib/acces-pieces";
import { database } from "@/lib/db";
import type { OperationReleve } from "@/lib/lecture-credits";

export async function revoirOperation(id:string, page:number, position:number, original:OperationReleve, form:FormData) {
  await exigerAccesDemo();
  if (!await exigerDroitFichier(id,"corriger")) throw Error("Accès refusé");
  const choix = form.get("choix");
  if (choix !== "confirmer" && choix !== "ecarter" && choix !== "rouvrir") return;
  if (!Number.isSafeInteger(position) || position < 0 || !Number.isSafeInteger(page) || page < 1) return;
  const db = await database();
  // Comparaison atomique de la ligne affichée, y compris sa décision antérieure.
  await db.query(
    `UPDATE fichiers_analyses f SET pages=jsonb_set(f.pages,$2::text[], $4::jsonb)
     FROM dossiers d WHERE f.id::text=$1 AND f.type='releve' AND f.dossier_id=d.id
     AND d.statut <> 'Pré-étude validée'
     AND f.pages #> $2::text[] = $3::jsonb
     AND (f.pages #> $2::text[])->>'nature' IN ('Échéance possible','BPPF à identifier')`,
    [id,[String(page-1),"operations",String(position)],JSON.stringify(original),
      JSON.stringify({...original,revue:choix === "rouvrir" ? undefined : choix})],
  );
  revalidatePath("/courtier");
}
