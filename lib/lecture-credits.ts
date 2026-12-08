/**
 * Lecture d’échéances et commissions sur relevés fictifs (JACQ-35 · JACQ-38).
 * Hypothèses écrites — jamais un barème bancaire validé.
 */

export type QualiteEcheance = "ech_pret" | "bppf_a_valider" | "autre";

export type LigneEcheance = {
  date: string | null;
  montantCentimes: number | null;
  libelle: string;
  qualite: QualiteEcheance;
  page: number;
  ligneSource: string;
  /** Faux positif potentiel (ex. BPPF) — le courtier peut écarter. */
  fauxPositifPossible: boolean;
};

export type LigneCommission = {
  date: string | null;
  montantCentimes: number | null;
  libelle: string;
  page: number;
  ligneSource: string;
  variante: string;
};

const normaliser = (texte: string) =>
  texte.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase();

function parseMontant(brut: string): number | null {
  const n = Number(brut.replace(/\s|[,.](?=\d{3}\b)/g, "").replace(",", "."));
  if (!Number.isFinite(n)) return null;
  const centimes = Math.round(n * 100);
  return Number.isSafeInteger(centimes) ? centimes : null;
}

function parseDateFr(brut: string): string | null {
  const m = brut.match(/^(\d{2})\/(\d{2})\/(20\d{2})$/);
  if (!m) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

/**
 * Repère les lignes d’échéance sur le texte d’une page de relevé.
 * ECH PRÊT = candidat fort ; BPPF = indice à valider (faux positif possible).
 */
export function lireEcheancesReleve(texte: string, page: number): LigneEcheance[] {
  const lignes = texte.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out: LigneEcheance[] = [];

  for (const ligne of lignes) {
    const source = normaliser(ligne);
    const dateMatch = ligne.match(/(\d{2}\/\d{2}\/20\d{2})/);
    const montantMatch = ligne.match(/(-?\d{1,3}(?:[ \u00a0\u202f]\d{3})*|\d+)[,.]\d{2}/);
    const date = dateMatch ? parseDateFr(dateMatch[1]) : null;
    const brut = montantMatch ? parseMontant(montantMatch[0]) : null;
    // Débit relevé souvent négatif → montant d’échéance = valeur absolue pour rattachement.
    const montantCentimes = brut == null ? null : Math.abs(brut);

    if (/\bECH(?:EANCE)?\s*PRET\b/.test(source) || /\bECH\s+PRET\b/.test(source)) {
      out.push({
        date,
        montantCentimes,
        libelle: ligne,
        qualite: "ech_pret",
        page,
        ligneSource: ligne,
        fauxPositifPossible: false,
      });
      continue;
    }
    if (/\bBPPF\b/.test(source)) {
      out.push({
        date,
        montantCentimes,
        libelle: ligne,
        qualite: "bppf_a_valider",
        page,
        ligneSource: ligne,
        fauxPositifPossible: true,
      });
    }
  }
  return out;
}

/**
 * Signale les commissions d’intervention sans inventer de seuil (JACQ-38).
 * Décision dossier = revue courtier.
 */
export function lireCommissionsIntervention(texte: string, page: number): LigneCommission[] {
  const lignes = texte.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out: LigneCommission[] = [];
  const motifs: { re: RegExp; variante: string }[] = [
    { re: /\bCOMMISSION(?:S)?\s+D['’]?\s*INTERVENTION\b/, variante: "commission_intervention" },
    { re: /\bFRAIS\s+D['’]?\s*INTERVENTION\b/, variante: "frais_intervention" },
    { re: /\bCOM\.?\s*INTERVENTION\b/, variante: "com_intervention_abrege" },
  ];

  for (const ligne of lignes) {
    const source = normaliser(ligne);
    for (const { re, variante } of motifs) {
      if (!re.test(source)) continue;
      const dateMatch = ligne.match(/(\d{2}\/\d{2}\/20\d{2})/);
      const montantMatch = ligne.match(/(-?\d{1,3}(?:[ \u00a0\u202f]\d{3})*|\d+)[,.]\d{2}/);
      const brut = montantMatch ? parseMontant(montantMatch[0]) : null;
      out.push({
        date: dateMatch ? parseDateFr(dateMatch[1]) : null,
        montantCentimes: brut == null ? null : Math.abs(brut),
        libelle: ligne,
        page,
        ligneSource: ligne,
        variante,
      });
      break;
    }
  }
  return out;
}

export const libelleQualiteEcheance: Record<QualiteEcheance, string> = {
  ech_pret: "ECH PRÊT",
  bppf_a_valider: "BPPF (à valider)",
  autre: "Autre libellé",
};
