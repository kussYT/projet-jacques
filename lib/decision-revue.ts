import { montantCentimes, lireNet } from "./net-verifie";
import type { Interpretation } from "./interpretation-documentaire";

export type DecisionRevue = "confirmer" | "corriger" | "illisible";

/**
 * Résout montant + citation pour une décision humaine.
 * Confirmer : net IA (`net_avant_impot`) si présent, sinon saisie formulaire
 * (proposition OCR / PDF affichée dans le panneau).
 */
export function resoudreDecisionRevue(params: {
  decision: DecisionRevue;
  interpretation?: Interpretation | null;
  montantSaisi: string;
  citationSaisie: string;
}): { montant: number | null; citation: string | null } {
  const { decision } = params;
  if (decision === "illisible") return { montant: null, citation: null };

  const original = lireNet(params.interpretation);
  const saisie = params.montantSaisi.trim();
  const citationSaisie = params.citationSaisie.trim();
  const montantFormulaire = saisie
    ? montantCentimes(saisie.includes(",") || saisie.includes(".") ? saisie : `${saisie},00`)
    : null;

  if (decision === "confirmer") {
    return {
      montant: original?.montant ?? montantFormulaire,
      citation: original?.citation ?? (citationSaisie || null),
    };
  }

  return {
    montant: montantFormulaire,
    citation: citationSaisie || null,
  };
}
