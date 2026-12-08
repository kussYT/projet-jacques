/**
 * Entrée grand public — règles d’attribution géo (JACQ-46).
 * Démo uniquement : départements fictifs → cabinets fictifs.
 */

import { cabinetsDemo } from "./personnes";

/** Carte département (préfixe code postal) → cabinet. */
export const regleGeoCabinets: Record<string, keyof typeof cabinetsDemo> = {
  "59": "cabinet-fictif-nord",
  "62": "cabinet-fictif-nord",
  "80": "cabinet-fictif-nord",
  "13": "cabinet-fictif-sud",
  "83": "cabinet-fictif-sud",
  "06": "cabinet-fictif-sud",
  "44": "cabinet-fictif-ouest",
  "35": "cabinet-fictif-ouest",
  "29": "cabinet-fictif-ouest",
};

export type AttributionProposee = {
  cabinetId: keyof typeof cabinetsDemo;
  regle: "geo" | "choix_client" | "reattribution";
  detail: string;
};

export function proposerAttributionGeo(codePostal: string): AttributionProposee | null {
  const cp = codePostal.replace(/\s/g, "");
  if (!/^\d{5}$/.test(cp)) return null;
  const dep = cp.slice(0, 2);
  const cabinetId = regleGeoCabinets[dep];
  if (!cabinetId) {
    return {
      cabinetId: "cabinet-fictif-nord",
      regle: "geo",
      detail: `Département ${dep} hors carte démo → défaut Nord (hypothèse produit).`,
    };
  }
  return {
    cabinetId,
    regle: "geo",
    detail: `Règle géo démo : CP ${cp} (dep. ${dep}) → ${cabinetsDemo[cabinetId]}.`,
  };
}

export type EntreeHistoriqueAttribution = {
  at: string;
  de: string | null;
  vers: string;
  motif: string;
  acteur: string;
};

export function ajouterReattribution(
  historique: EntreeHistoriqueAttribution[],
  de: string | null,
  vers: string,
  motif: string,
  acteur: string,
): EntreeHistoriqueAttribution[] {
  return [
    ...historique,
    {
      at: new Date().toISOString(),
      de,
      vers,
      motif,
      acteur,
    },
  ];
}
