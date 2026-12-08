/**
 * Relances ciblées (JACQ-48) — pas de relance auto pour OCR flou seul.
 */

export const modelesRelance = {
  piece_manquante_courriel: {
    canal: "courriel" as const,
    sujet: "Pièce manquante pour votre pré-étude (démo)",
    corps: "Bonjour, une pièce est encore attendue pour avancer le dossier fictif. Merci.",
  },
  piece_manquante_sms: {
    canal: "sms" as const,
    sujet: null,
    corps: "Jacques démo : une pièce manque encore pour votre dossier. Merci.",
  },
} as const;

export type ModeleRelance = keyof typeof modelesRelance;

export type RelanceStatut = "planifiee" | "envoyee" | "arretee_reception" | "echec" | "bloquee";

export type RelanceExistante = {
  pieceManquante: string;
  statut: RelanceStatut;
  motifBlocage: string | null;
};

/** Interdit une relance OCR isolée (incertitude image sans pièce manquante métier). */
export function peutRelancerPourOcr(incertitudeOcrSeule: boolean): {
  ok: boolean;
  motif: string | null;
} {
  if (incertitudeOcrSeule) {
    return { ok: false, motif: "Incertitude OCR isolée — pas de relance automatique." };
  }
  return { ok: true, motif: null };
}

/** Anti-doublon : une relance ouverte (planifiée/envoyée) pour la même pièce bloque. */
export function detecterDoublonRelance(
  pieceManquante: string,
  existantes: RelanceExistante[],
): RelanceExistante | null {
  return existantes.find((r) =>
    r.pieceManquante === pieceManquante
    && (r.statut === "planifiee" || r.statut === "envoyee")
  ) ?? null;
}

export function arreterSurReception(
  pieceManquante: string,
  existantes: RelanceExistante[],
): RelanceExistante[] {
  return existantes.map((r) =>
    r.pieceManquante === pieceManquante && (r.statut === "planifiee" || r.statut === "envoyee")
      ? { ...r, statut: "arretee_reception" as const, motifBlocage: null }
      : r
  );
}
