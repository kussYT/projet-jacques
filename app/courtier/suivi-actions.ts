"use server";

import { randomUUID } from "node:crypto";
import { exigerAccesDemo } from "@/lib/acces-demo";
import { lireActeurDemo } from "@/lib/acteur-demo";
import { peut } from "@/lib/cabinets";
import { database } from "@/lib/db";
import { journaliser } from "@/lib/journal";
import {
  detecterDoublonRelance,
  modelesRelance,
  peutRelancerPourOcr,
  type ModeleRelance,
} from "@/lib/relances";
import { revalidatePath } from "next/cache";

async function metaDossier(dossierId: string) {
  const db = await database();
  const { rows } = await db.query(
    `SELECT id, cabinet_id, cabinet_destinataire, agence_id FROM dossiers WHERE id::text = $1`,
    [dossierId],
  );
  const d = rows[0];
  if (!d) return null;
  return {
    id: d.id as string,
    cabinetId: (d.cabinet_id || d.cabinet_destinataire) as string | null,
    agenceId: d.agence_id as string | null,
  };
}

export async function ajouterNotePage(form: FormData) {
  await exigerAccesDemo();
  const acteur = await lireActeurDemo();
  const dossierId = String(form.get("dossierId") ?? "");
  const page = Number(form.get("page") ?? 0);
  const detail = String(form.get("detail") ?? "").trim().slice(0, 400);
  const meta = await metaDossier(dossierId);
  if (!meta || !detail || page < 1) return;
  if (!peut(acteur, "corriger", meta)) return;
  try {
    await journaliser({
      dossierId,
      type: "note_page",
      acteurCode: acteur.code,
      acteurRole: acteur.role,
      detail,
      page,
    });
  } catch {
    return;
  }
  revalidatePath("/courtier");
}

export async function creerRelance(form: FormData) {
  await exigerAccesDemo();
  const acteur = await lireActeurDemo();
  const dossierId = String(form.get("dossierId") ?? "");
  const piece = String(form.get("pieceManquante") ?? "").trim().slice(0, 80);
  const modele = String(form.get("modele") ?? "piece_manquante_courriel") as ModeleRelance;
  const ocrSeul = form.get("ocrSeul") === "1";
  const meta = await metaDossier(dossierId);
  if (!meta || !piece) return;
  if (!peut(acteur, "relancer", meta)) return;

  const ocr = peutRelancerPourOcr(ocrSeul);
  const db = await database();
  if (!ocr.ok) {
    await db.query(
      `INSERT INTO relances (id, dossier_id, piece_manquante, canal, modele, statut, motif_blocage)
       VALUES ($1::uuid, $2::uuid, $3, 'sms', $4, 'bloquee', $5)`,
      [randomUUID(), dossierId, piece, modele, ocr.motif],
    );
    await journaliser({
      dossierId,
      type: "relance",
      acteurCode: acteur.code,
      acteurRole: acteur.role,
      detail: ocr.motif ?? "Relance bloquée",
    });
    revalidatePath("/courtier");
    return;
  }

  if (!Object.hasOwn(modelesRelance, modele)) return;
  const { rows } = await db.query(
    `SELECT piece_manquante, statut, motif_blocage FROM relances WHERE dossier_id::text = $1`,
    [dossierId],
  );
  const existantes = rows.map((r) => ({
    pieceManquante: r.piece_manquante as string,
    statut: r.statut,
    motifBlocage: r.motif_blocage as string | null,
  }));
  if (detecterDoublonRelance(piece, existantes)) return;

  const m = modelesRelance[modele];
  await db.query(
    `INSERT INTO relances (id, dossier_id, piece_manquante, canal, modele, statut, envoyee_le)
     VALUES ($1::uuid, $2::uuid, $3, $4, $5, 'envoyee', now())`,
    [randomUUID(), dossierId, piece, m.canal, modele],
  );
  await journaliser({
    dossierId,
    type: "relance",
    acteurCode: acteur.code,
    acteurRole: acteur.role,
    detail: `Relance ${m.canal} · ${piece}`,
  });
  revalidatePath("/courtier");
}

export async function arreterRelanceReception(form: FormData) {
  await exigerAccesDemo();
  const acteur = await lireActeurDemo();
  const dossierId = String(form.get("dossierId") ?? "");
  const piece = String(form.get("pieceManquante") ?? "").trim();
  const meta = await metaDossier(dossierId);
  if (!meta || !piece) return;
  if (!peut(acteur, "relancer", meta)) return;
  const db = await database();
  await db.query(
    `UPDATE relances SET statut = 'arretee_reception', arretee_le = now(), motif_blocage = NULL
     WHERE dossier_id::text = $1 AND piece_manquante = $2
       AND statut IN ('planifiee', 'envoyee')`,
    [dossierId, piece],
  );
  await journaliser({
    dossierId,
    type: "relance",
    acteurCode: acteur.code,
    acteurRole: acteur.role,
    detail: `Arrêt relance sur réception · ${piece}`,
  });
  revalidatePath("/courtier");
}
