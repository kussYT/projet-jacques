/**
 * Capacité de purge / suppression (JACQ-60 / point d’arrêt pilote).
 * Opère sur un magasin en mémoire / fixture — pas de base non locale.
 */

export type MagasinDossier = {
  dossiers: Record<string, unknown>;
  pieces: Record<string, { dossierId: string; octets?: number }>;
  extractions: Record<string, { dossierId: string; pieceId: string }>;
  caches: Record<string, { dossierId: string }>;
  exports: Record<string, { dossierId: string; contenu?: string }>;
  sauvegardes: Record<string, { dossierId: string; snapshot: unknown }>;
  journal: Array<{ at: string; acteur: string; evenement: string; detail: string }>;
};

export type RapportPurge = {
  dossierId: string;
  ok: boolean;
  supprime: {
    dossier: boolean;
    pieces: number;
    extractions: number;
    caches: number;
    exports: number;
    sauvegardes: number;
  };
  restes: string[];
  evenement: { at: string; acteur: string; evenement: string; detail: string };
};

export function creerMagasinVide(): MagasinDossier {
  return {
    dossiers: {},
    pieces: {},
    extractions: {},
    caches: {},
    exports: {},
    sauvegardes: {},
    journal: [],
  };
}

export function chargerFixtureDansMagasin(
  magasin: MagasinDossier,
  fixture: {
    dossierId: string;
    pieces?: Array<{ pieceId: string }>;
    extractions?: Array<{ extractionId: string; pieceId: string }>;
    caches?: Array<{ cacheId: string }>;
    exports?: Array<{ exportId: string; contenu?: string }>;
  },
): MagasinDossier {
  const id = fixture.dossierId;
  magasin.dossiers[id] = { ...fixture };
  for (const p of fixture.pieces ?? []) {
    magasin.pieces[p.pieceId] = { dossierId: id, octets: 1 };
  }
  for (const e of fixture.extractions ?? []) {
    magasin.extractions[e.extractionId] = { dossierId: id, pieceId: e.pieceId };
  }
  for (const c of fixture.caches ?? []) {
    magasin.caches[c.cacheId] = { dossierId: id };
  }
  for (const x of fixture.exports ?? []) {
    magasin.exports[x.exportId] = { dossierId: id, contenu: x.contenu };
  }
  return magasin;
}

/**
 * Purge complète d’un dossier fictif : originaux, extractions, caches, exports, sauvegardes liées.
 * Empêche la réapparition si une sauvegarde du même dossierId existait.
 */
export function purgerDossier(
  magasin: MagasinDossier,
  dossierId: string,
  acteur: string,
  at = new Date().toISOString(),
): RapportPurge {
  const restes: string[] = [];
  let pieces = 0;
  let extractions = 0;
  let caches = 0;
  let exports = 0;
  let sauvegardes = 0;

  for (const [k, v] of Object.entries(magasin.pieces)) {
    if (v.dossierId === dossierId) {
      delete magasin.pieces[k];
      pieces += 1;
    }
  }
  for (const [k, v] of Object.entries(magasin.extractions)) {
    if (v.dossierId === dossierId) {
      delete magasin.extractions[k];
      extractions += 1;
    }
  }
  for (const [k, v] of Object.entries(magasin.caches)) {
    if (v.dossierId === dossierId) {
      delete magasin.caches[k];
      caches += 1;
    }
  }
  for (const [k, v] of Object.entries(magasin.exports)) {
    if (v.dossierId === dossierId) {
      delete magasin.exports[k];
      exports += 1;
    }
  }
  for (const [k, v] of Object.entries(magasin.sauvegardes)) {
    if (v.dossierId === dossierId) {
      delete magasin.sauvegardes[k];
      sauvegardes += 1;
    }
  }

  const avaitDossier = Object.prototype.hasOwnProperty.call(magasin.dossiers, dossierId);
  delete magasin.dossiers[dossierId];

  // Contrôle post-purge
  if (magasin.dossiers[dossierId]) restes.push("dossier");
  if (Object.values(magasin.pieces).some((p) => p.dossierId === dossierId)) restes.push("pieces");
  if (Object.values(magasin.extractions).some((e) => e.dossierId === dossierId)) restes.push("extractions");
  if (Object.values(magasin.caches).some((c) => c.dossierId === dossierId)) restes.push("caches");
  if (Object.values(magasin.exports).some((x) => x.dossierId === dossierId)) restes.push("exports");
  if (Object.values(magasin.sauvegardes).some((s) => s.dossierId === dossierId)) restes.push("sauvegardes");

  const evenement = {
    at,
    acteur,
    evenement: "purge_dossier",
    detail: `Purge complète dossier ${dossierId}`,
  };
  magasin.journal.push(evenement);

  return {
    dossierId,
    ok: restes.length === 0 && avaitDossier,
    supprime: { dossier: avaitDossier, pieces, extractions, caches, exports, sauvegardes },
    restes,
    evenement,
  };
}

/** Tente de restaurer une sauvegarde : doit échouer si la sauvegarde a été purgée. */
export function restaurerDepuisSauvegarde(
  magasin: MagasinDossier,
  sauvegardeId: string,
): { ok: boolean; motif: string } {
  const snap = magasin.sauvegardes[sauvegardeId];
  if (!snap) {
    return { ok: false, motif: "Sauvegarde absente — purge effective ou identifiant inconnu." };
  }
  const dossierId = snap.dossierId;
  magasin.dossiers[dossierId] = snap.snapshot;
  return { ok: true, motif: "" };
}
