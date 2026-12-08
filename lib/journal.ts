/**
 * Journal du dossier (JACQ-47) — notes factuelles ; pas de notes santé.
 */
import { database } from "./db";
import type { RoleAcces } from "./droits";

export const typesJournal = [
  "depot",
  "lecture",
  "changement_valeur",
  "demande",
  "message",
  "rdv",
  "transmission",
  "note_page",
  "attribution",
  "relance",
  "invitation",
] as const;

export type TypeJournal = (typeof typesJournal)[number];

export type EntreeJournal = {
  id: number;
  dossierId: string;
  type: string;
  acteurCode: string | null;
  acteurRole: string | null;
  detail: string | null;
  page: number | null;
  noteSensible: boolean;
  date: string;
};

const MOTIFS_SANTE = /\b(sant[eé]|maladie|patholog|handicap|m[eé]dical)\b/i;

/** Refuse les notes sensibles santé (critère JACQ-47). */
export function validerNoteFactuelle(detail: string): { ok: true } | { ok: false; motif: string } {
  if (MOTIFS_SANTE.test(detail)) {
    return { ok: false, motif: "Note sensible (santé) refusée — notes factuelles uniquement." };
  }
  return { ok: true };
}

export async function journaliser(params: {
  dossierId: string;
  type: TypeJournal;
  acteurCode?: string | null;
  acteurRole?: string | null;
  detail?: string | null;
  page?: number | null;
}) {
  if (params.detail) {
    const v = validerNoteFactuelle(params.detail);
    if (!v.ok) throw new Error(v.motif);
  }
  const db = await database();
  await db.query(
    `INSERT INTO dossier_journal (dossier_id, type, acteur_code, acteur_role, detail, page, note_sensible)
     VALUES ($1::uuid, $2, $3, $4, $5, $6, false)`,
    [
      params.dossierId,
      params.type,
      params.acteurCode ?? null,
      params.acteurRole ?? null,
      params.detail ?? null,
      params.page ?? null,
    ],
  );
}

export async function lireJournal(
  dossierId: string,
  role: RoleAcces,
): Promise<EntreeJournal[]> {
  const db = await database();
  const { rows } = await db.query(
    `SELECT id, dossier_id, type, acteur_code, acteur_role, detail, page, note_sensible, date
     FROM dossier_journal WHERE dossier_id::text = $1 ORDER BY date ASC, id ASC`,
    [dossierId],
  );
  return rows
    .filter((r) => {
      if (r.note_sensible) return false;
      // Agence : journal filtré (pas de détails pièces / citations pages).
      if (role === "agence") {
        return ["depot", "lecture", "demande", "rdv", "transmission", "attribution", "relance"].includes(r.type)
          && r.type !== "note_page";
      }
      return true;
    })
    .map((r) => ({
      id: Number(r.id),
      dossierId: r.dossier_id,
      type: r.type,
      acteurCode: r.acteur_code,
      acteurRole: r.acteur_role,
      detail: role === "agence" && r.type === "note_page" ? null : r.detail,
      page: role === "agence" ? null : r.page,
      noteSensible: r.note_sensible,
      date: new Date(r.date).toISOString(),
    }));
}

/** Neutralise les préfixes formules tableur (=, +, -, @, tab). */
export function neutraliserCelluleCsv(valeur: string): string {
  const nettoye = valeur.replace(/[\r\n;]/g, " ");
  return /^[=+\-@\t]/.test(nettoye) ? `'${nettoye}` : nettoye;
}

export function exporterJournalCsv(entrees: EntreeJournal[]): string {
  const lignes = ["date;type;acteur;role;page;detail"];
  for (const e of entrees) {
    const detail = neutraliserCelluleCsv(e.detail ?? "");
    lignes.push([
      e.date,
      e.type,
      e.acteurCode ?? "",
      e.acteurRole ?? "",
      e.page ?? "",
      detail,
    ].join(";"));
  }
  return lignes.join("\n");
}
