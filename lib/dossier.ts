import { facesIdentite } from "./identite";

export const biens = {
  ancien: "Ancien",
  neuf: "Neuf",
};

export const situations = {
  salarie: "Salarié",
  public: "Fonction publique",
  cdi: "Salarié en CDI",
  independant: "Indépendant",
  retraite: "Retraité",
  autre: "Autre situation",
};

export const justificatifs = {
  identite: "Pièce d’identité",
  domicile: "Justificatif de domicile",
  salaire: "Bulletin de salaire",
  impots: "Avis d’imposition",
  banque: "Relevé bancaire",
  credits: "Tableau d’amortissement d’un crédit en cours",
};

export const taillePiece = 10 * 1024 * 1024;
export const tailleDossier = 25 * 1024 * 1024;

export const piecesConditionnelles = {
  contrat: "Contrat de travail · Emprunteur",
  fiscal: "Justificatif fiscal · Emprunteur",
  contrat_co: "Contrat de travail · Co-emprunteur",
  fiscal_co: "Justificatif fiscal · Co-emprunteur",
} as const;

export const categoriesPieces: Record<string, string> = {
  ...justificatifs,
  ...facesIdentite,
  ...piecesConditionnelles,
  complement: "Pièce complémentaire",
};

export function dateParis() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
}

export function pieceCDI(debut: string, coemprunteur = false, reference = dateParis()) {
  const date = new Date(debut + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(debut) || !Number.isFinite(date.getTime())
    || date.toISOString().slice(0, 10) !== debut || debut > reference || debut < "1900-01-01") return null;

  const mois = date.getUTCMonth();
  const annee = date.getUTCFullYear() + 1;
  const dernierJour = new Date(Date.UTC(annee, mois + 1, 0)).getUTCDate();
  const anniversaire = new Date(Date.UTC(annee, mois, Math.min(date.getUTCDate(), dernierJour)));
  const fiscal = anniversaire.toISOString().slice(0, 10) <= reference;
  if (fiscal) return coemprunteur ? "fiscal_co" : "fiscal";
  return coemprunteur ? "contrat_co" : "contrat";
}

export const euroDate = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long", timeStyle: "short", timeZone: "Europe/Paris",
});
