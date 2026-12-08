/**
 * Simulation indicative versionnée (JACQ-40 · JACQ-41).
 * Le taux est une **hypothèse écrite**, jamais une offre / barème validé.
 * Hypothèse A3-c (Phase 2, non validée Jacques) : mensualité + capital + taux éditable.
 */

import { estimation } from "./estimation";

export type HypothesesSimulation = {
  /** Taux annuel % — toujours libellé « hypothèse », jamais « offre ». */
  tauxHypothese: number;
  dureeAnnees: number;
  prix: number;
  apport: number;
  revenuMensuel: number;
  /** Encours mensuels (crédits en cours). */
  encoursMensuels: number;
  fraisAcquisition: number;
  fraisGarantie: number;
  assuranceMensuelleIncluse: boolean;
  /** Vue affichée (A3 — ouvert). */
  vue: "mensualite_capitale" | "mensualite_seule" | "capital_seul";
  noteHypotheses: string;
};

export type ResultatSimulation = {
  mensualite: number;
  endettement: number;
  reste: number;
  capacite: number;
  /** Enveloppe totale indicative = prix + frais − apport (hors intérêts). */
  enveloppeTotale: number;
  besoinEmprunt: number;
};

export type VersionSimulation = {
  id: string;
  dossierId: string;
  numero: number;
  label: string;
  hypotheses: HypothesesSimulation;
  resultat: ResultatSimulation;
  creeLe: string;
  auteur: string;
};

export const HYPOTHESE_TAUX_DEFAUT = 3.45;
export const LIBELLE_TAUX =
  "Taux annuel (hypothèse de calcul — pas une offre bancaire)";

export function calculerSimulation(h: HypothesesSimulation): ResultatSimulation {
  const besoinEmprunt = Math.max(0, h.prix + h.fraisAcquisition + h.fraisGarantie - h.apport);
  // La calculette existante prend prix/apport ; on y injecte les frais dans le besoin net.
  const prixEffectif = h.apport + besoinEmprunt;
  const base = estimation(
    prixEffectif,
    h.apport,
    h.dureeAnnees,
    h.tauxHypothese,
    h.revenuMensuel,
    h.encoursMensuels,
  );
  return {
    mensualite: base.mensualite,
    endettement: base.endettement,
    reste: base.reste,
    capacite: base.capacite,
    enveloppeTotale: h.prix + h.fraisAcquisition + h.fraisGarantie,
    besoinEmprunt,
  };
}

export function hypothesesDepuisDossier(input: {
  prix: number;
  apport: number;
  duree: number;
  taux: number;
  revenu: number;
  charges: number;
  fraisAcquisition?: number;
  fraisGarantie?: number;
}): HypothesesSimulation {
  return {
    tauxHypothese: input.taux,
    dureeAnnees: input.duree,
    prix: input.prix,
    apport: input.apport,
    revenuMensuel: input.revenu,
    encoursMensuels: input.charges,
    fraisAcquisition: input.fraisAcquisition ?? 0,
    fraisGarantie: input.fraisGarantie ?? 0,
    assuranceMensuelleIncluse: true,
    vue: "mensualite_capitale",
    noteHypotheses:
      "Hypothèses de démo (Phase 2 A3-c / Lot 04) — non validées comme barème. " +
      "Frais d’acquisition et de garantie documentés pour comparaison de versions.",
  };
}

/** Compare deux versions pour l’UI courtier (JACQ-41). */
export function diffVersions(a: VersionSimulation, b: VersionSimulation) {
  return {
    taux: { a: a.hypotheses.tauxHypothese, b: b.hypotheses.tauxHypothese },
    fraisAcquisition: { a: a.hypotheses.fraisAcquisition, b: b.hypotheses.fraisAcquisition },
    fraisGarantie: { a: a.hypotheses.fraisGarantie, b: b.hypotheses.fraisGarantie },
    mensualite: { a: a.resultat.mensualite, b: b.resultat.mensualite },
    capacite: { a: a.resultat.capacite, b: b.resultat.capacite },
  };
}

export function alerteFinanciereCritique(resultat: ResultatSimulation, revenu: number): string | null {
  if (revenu <= 0) return "Revenu nul — calcul d’endettement non fiable (alerte, pas de silence).";
  if (resultat.endettement > 50) {
    return `Endettement indicatif ${resultat.endettement.toFixed(1)} % — écart aberrant à revoir (hypothèse, pas offre).`;
  }
  if (resultat.reste < 0) {
    return "Reste à vivre négatif — signalé explicitement, aucun lissage silencieux.";
  }
  return null;
}
