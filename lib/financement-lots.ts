/**
 * Isoler les évolutions de financement (JACQ-42 / §30).
 * PTZ, regroupement, prêts relais, contreparties = sous-lots séparés,
 * hors mélange dans la démo initiale Lot 04.
 */

export type SousLotFinancement = {
  id: "ptz" | "regroupement" | "prets_relais" | "contreparties_bancaires";
  titre: string;
  statut: "hors_demo_initiale" | "etude";
  exigence: string;
};

export const SOUS_LOTS_FINANCEMENT: SousLotFinancement[] = [
  {
    id: "ptz",
    titre: "PTZ",
    statut: "hors_demo_initiale",
    exigence: "Calcul versionné sur règles officielles datées + exemples métier + test séparé.",
  },
  {
    id: "regroupement",
    titre: "Regroupement de crédits",
    statut: "hors_demo_initiale",
    exigence: "Rattacher plusieurs encours, offres et tableaux — lot distinct du cas deux prêts proches.",
  },
  {
    id: "prets_relais",
    titre: "Prêts multiples / relais",
    statut: "hors_demo_initiale",
    exigence: "Règles datées et test de calcul séparé — pas mélangé à la simulation indicative.",
  },
  {
    id: "contreparties_bancaires",
    titre: "Contreparties bancaires",
    statut: "hors_demo_initiale",
    exigence: "Domiciliation, assurances, etc. — lot distinct après décisions métier.",
  },
];

export function messageIsolationDemo() {
  return (
    "Démo Lot 04 : deux crédits fictifs + simulation indicative versionnée uniquement. " +
    "PTZ / regroupement / relais / contreparties restent des sous-lots séparés (JACQ-42)."
  );
}
