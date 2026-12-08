/**
 * Cycle de vie partage bancaire contrôlé (JACQ-54) — états purs, fixtures.
 * Aucun envoi réseau. Distingue manuel / transmission / réception / versement.
 */

export const etatsPartage = ["manuel", "transmission", "reception", "versement", "revoque", "expire"] as const;
export type EtatPartage = (typeof etatsPartage)[number];

export type PartageBancaire = {
  partageId: string;
  dossierId: string;
  destinataire: string;
  fichiers: string[];
  expireLe: string;
  etat: EtatPartage;
  permissionEnvoi: boolean;
  consultations: Array<{ at: string; acteur: string }>;
  journal: Array<{ at: string; evenement: string; detail: string }>;
};

export function creerPartage(params: {
  partageId: string;
  dossierId: string;
  destinataire: string;
  fichiers: string[];
  expireLe: string;
  permissionEnvoi: boolean;
  at?: string;
}): PartageBancaire {
  const at = params.at ?? new Date().toISOString();
  if (!params.destinataire.trim()) {
    throw new Error("Destinataire requis.");
  }
  if (params.fichiers.length === 0) {
    throw new Error("Au moins un fichier choisi.");
  }
  return {
    partageId: params.partageId,
    dossierId: params.dossierId,
    destinataire: params.destinataire,
    fichiers: [...params.fichiers],
    expireLe: params.expireLe,
    etat: "manuel",
    permissionEnvoi: params.permissionEnvoi,
    consultations: [],
    journal: [{ at, evenement: "creation", detail: "Partage préparé (manuel)" }],
  };
}

export function transmettre(partage: PartageBancaire, at = new Date().toISOString()): PartageBancaire {
  if (partage.etat === "revoque" || partage.etat === "expire") {
    throw new Error("Partage inactif.");
  }
  if (!partage.permissionEnvoi) {
    throw new Error("Permission d’envoi absente.");
  }
  if (estExpire(partage, at)) {
    return { ...partage, etat: "expire", journal: [...partage.journal, { at, evenement: "expire", detail: "TTL dépassé" }] };
  }
  return {
    ...partage,
    etat: "transmission",
    journal: [...partage.journal, { at, evenement: "transmission", detail: "Envoi déclaré" }],
  };
}

export function enregistrerConsultation(
  partage: PartageBancaire,
  acteur: string,
  at = new Date().toISOString(),
): PartageBancaire {
  if (partage.etat === "revoque") throw new Error("Partage révoqué.");
  if (estExpire(partage, at) || partage.etat === "expire") {
    return { ...partage, etat: "expire", journal: [...partage.journal, { at, evenement: "expire", detail: "Consultation refusée — expiré" }] };
  }
  return {
    ...partage,
    etat: "reception",
    consultations: [...partage.consultations, { at, acteur }],
    journal: [...partage.journal, { at, evenement: "reception", detail: `Consultation ${acteur}` }],
  };
}

export function marquerVersement(partage: PartageBancaire, at = new Date().toISOString()): PartageBancaire {
  if (partage.etat !== "reception" && partage.etat !== "transmission") {
    throw new Error("Versement seulement après transmission/réception.");
  }
  return {
    ...partage,
    etat: "versement",
    journal: [...partage.journal, { at, evenement: "versement", detail: "Fonds versés — événement métier distinct" }],
  };
}

export function revoquer(partage: PartageBancaire, at = new Date().toISOString()): PartageBancaire {
  return {
    ...partage,
    etat: "revoque",
    journal: [...partage.journal, { at, evenement: "revoque", detail: "Révocation courtier" }],
  };
}

export function estExpire(partage: PartageBancaire, maintenant: string): boolean {
  return Date.parse(maintenant) > Date.parse(partage.expireLe);
}
