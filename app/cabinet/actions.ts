"use server";

import { randomUUID } from "node:crypto";
import { exigerAccesDemo } from "@/lib/acces-demo";
import { lireActeurDemo } from "@/lib/acteur-demo";
import { database } from "@/lib/db";
import { journaliser } from "@/lib/journal";
import { ajouterReattribution } from "@/lib/attribution";
import { cabinetsDemo } from "@/lib/personnes";
import { revalidatePath } from "next/cache";

export async function mettreAJourCabinet(form: FormData) {
  await exigerAccesDemo();
  const acteur = await lireActeurDemo();
  if (acteur.role !== "responsable" || !acteur.cabinetId || acteur.revoque) return;
  const siege = String(form.get("siege") ?? "").trim().slice(0, 200);
  const siret = String(form.get("siret") ?? "").trim().slice(0, 20);
  const orias = String(form.get("orias") ?? "").trim().slice(0, 40);
  const justification = String(form.get("justification") ?? "").trim().slice(0, 500);
  const db = await database();
  await db.query(
    `UPDATE cabinets SET siege = $2, siret = $3, orias = $4, justification = $5,
       verifie_le = COALESCE(verifie_le, now())
     WHERE id = $1`,
    [acteur.cabinetId, siege || null, siret || null, orias || null, justification || null],
  );
  revalidatePath("/cabinet");
}

export async function revoquerMembre(form: FormData) {
  await exigerAccesDemo();
  const acteur = await lireActeurDemo();
  if (acteur.role !== "responsable" || !acteur.cabinetId || acteur.revoque) return;
  const membreId = String(form.get("membreId") ?? "");
  if (!/^[\da-f-]{36}$/i.test(membreId)) return;
  const db = await database();
  await db.query(
    `UPDATE cabinet_membres
     SET actif = false, revoque_le = now(), invitation_statut = 'revoquee'
     WHERE id::text = $1 AND cabinet_id = $2 AND role <> 'responsable'`,
    [membreId, acteur.cabinetId],
  );
  revalidatePath("/cabinet");
}

export async function reattribuerDossier(form: FormData) {
  await exigerAccesDemo();
  const acteur = await lireActeurDemo();
  if (acteur.role !== "responsable" || !acteur.cabinetId || acteur.revoque) return;
  const dossierId = String(form.get("dossierId") ?? "");
  const vers = String(form.get("vers") ?? "");
  const motif = String(form.get("motif") ?? "Réattribution démo").trim().slice(0, 200);
  if (!/^[\da-f-]{36}$/i.test(dossierId) || !Object.hasOwn(cabinetsDemo, vers)) return;
  const db = await database();
  const { rows } = await db.query(
    `SELECT id, cabinet_id, cabinet_destinataire, attribution_historique
     FROM dossiers WHERE id::text = $1`,
    [dossierId],
  );
  const d = rows[0];
  if (!d) return;
  const de = d.cabinet_id || d.cabinet_destinataire;
  if (de !== acteur.cabinetId) return;
  const hist = ajouterReattribution(
    Array.isArray(d.attribution_historique) ? d.attribution_historique : [],
    de,
    vers,
    motif,
    acteur.code,
  );
  await db.query(
    `UPDATE dossiers SET cabinet_id = $2, cabinet_destinataire = $2, agence_id = NULL,
       attribution_historique = $3::jsonb WHERE id::text = $1`,
    [dossierId, vers, JSON.stringify(hist)],
  );
  await journaliser({
    dossierId,
    type: "attribution",
    acteurCode: acteur.code,
    acteurRole: acteur.role,
    detail: `Réattribution ${de} → ${vers} — ${motif}. Ancien accès retiré.`,
  });
  revalidatePath("/cabinet");
  revalidatePath("/courtier");
}

export async function basculerBoite(form: FormData) {
  await exigerAccesDemo();
  const acteur = await lireActeurDemo();
  if (!acteur.membreId || acteur.revoque) return;
  if (acteur.role !== "courtier" && acteur.role !== "responsable") return;
  const connectee = form.get("connectee") === "1";
  const db = await database();
  await db.query(
    `INSERT INTO boites_courtier (id, membre_id, connectee, revoquee_le)
     VALUES ($1::uuid, $2::uuid, $3, CASE WHEN $3 THEN NULL ELSE now() END)
     ON CONFLICT (membre_id) DO UPDATE SET
       connectee = EXCLUDED.connectee,
       revoquee_le = EXCLUDED.revoquee_le`,
    [randomUUID(), acteur.membreId, connectee],
  );
  revalidatePath("/cabinet");
  revalidatePath("/courtier");
}
