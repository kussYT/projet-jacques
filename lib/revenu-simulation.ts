/**
 * Revenu mensuel foyer pour une simulation indicative (JACQ-40).
 * Par personne : fiscal retenu → H-base (validation humaine) → déclaré / revenu_retenu.
 * Ne jamais remplacer un co-emprunteur validé H-base par son seul déclaré
 * quand l’autre a un fiscal renseigné.
 */

export type MontantsPersonne = {
  declare: number;
  fiscal: number | null;
  /** Moyenne H-base validée humaine (€ entiers), si disponible. */
  retenuHbase: number | null;
  /** Colonne dossiers.revenu_retenu (€), emprunteur seulement. */
  revenuRetenuColonne?: number | null;
};

export function revenuPersonnePourSimulation(p: MontantsPersonne): number {
  if (p.fiscal != null) return p.fiscal;
  if (p.retenuHbase != null) return p.retenuHbase;
  if (p.revenuRetenuColonne != null) return p.revenuRetenuColonne;
  return p.declare;
}

export function revenuFoyerPourSimulation(emprunteur: MontantsPersonne, coemprunteur: MontantsPersonne | null): {
  revenuMensuel: number;
  sourceRevenu: string;
} {
  const emp = revenuPersonnePourSimulation(emprunteur);
  const co = coemprunteur ? revenuPersonnePourSimulation(coemprunteur) : 0;
  const sources: string[] = [];
  const label = (p: MontantsPersonne, role: string) => {
    if (p.fiscal != null) return `${role}:fiscal`;
    if (p.retenuHbase != null) return `${role}:H-base`;
    if (p.revenuRetenuColonne != null) return `${role}:revenu_retenu`;
    return `${role}:déclaré`;
  };
  sources.push(label(emprunteur, "emprunteur"));
  if (coemprunteur) sources.push(label(coemprunteur, "co"));
  return {
    revenuMensuel: emp + co,
    sourceRevenu: sources.join(" + "),
  };
}
