export const facesIdentite = {
  identite_recto: "Recto de la carte d’identité",
  identite_verso: "Verso de la carte d’identité",
} as const;

export type FaceIdentite = keyof typeof facesIdentite;

export function estFaceIdentite(categorie: string): categorie is FaceIdentite {
  return Object.hasOwn(facesIdentite, categorie);
}

export type ControleIdentite = {
  motif_identite: string | null;
  verifiee_le: Date | null;
};

export function statutIdentite(piece?: ControleIdentite) {
  if (!piece) return "Manquante";
  if (piece.verifiee_le) return "Vérifiée par le courtier";
  return piece.motif_identite ? "À renvoyer" : "À vérifier";
}
