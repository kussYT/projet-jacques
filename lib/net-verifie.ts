import type { Interpretation } from "./interpretation-documentaire";

export type VerdictNet = "exact" | "incorrect" | "a_verifier";

export type RevueNet = {
  id: string;
  fichier_id: string;
  page: number;
  montant_centimes: number | null;
  citation: string | null;
  verdict_relecture: VerdictNet | null;
};

export function montantCentimes(saisie: string): number | null {
  const match = saisie.trim().match(/^(\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d{1,8})[,.](\d{2})(?:\s*(?:€|EUR))?$/i);
  if (!match) return null;
  const centimes = Number(match[1].replace(/\s/g, "")) * 100 + Number(match[2]);
  return centimes <= 2_147_483_647 ? centimes : null;
}

export function lireNet(interpretation?: Interpretation | null) {
  if (interpretation?.etat !== "lu") return null;
  const lignes = interpretation.extraits.filter(({ champ }) => champ === "net_avant_impot");
  const montants = new Set(lignes.map(({ valeur }) => montantCentimes(valeur)));
  const montant = montants.size === 1 ? montantCentimes(lignes[0].valeur) : null;
  return montant === null ? null : { montant, citation: lignes[0].citation };
}

export function comparerNet(attendu: number | null, obtenu: number | null): VerdictNet {
  if (attendu === obtenu) return "exact";
  return obtenu === null ? "a_verifier" : "incorrect";
}
