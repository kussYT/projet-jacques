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

function lignesBancaires(texte: string) {
  // Seul un montant isolé peut prolonger une ligne datée, sur la même page.
  return texte.replace(/\b(\d{2})[.-](\d{2})[.-](20\d{2})\b/g, "$1/$2/$3")
    .replace(/^(\d{2}\/\d{2}\/20\d{2}[^\r\n]+)\r?\n([ \t]*[+−-]?[ \t]*[\d \u00a0\u202f]+[,.]\d{2}[ \t]*(?:€|EUR)?[ \t]*)$/gmi,
      (tout, ligne, suite) => /[,.]\d{2}\b/.test(ligne) ? tout : ligne + " " + suite.trim())
    .split(/\r?\n/);
}

function montantUnique(ligne: string) {
  const valeurs = ligne.match(/\b(?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)[,.]\d{2}\b/g);
  return valeurs?.length === 1 ? parseMontant(valeurs[0]) : null;
}

function parseDateFr(brut: string): string | null {
  const m = brut.match(/^(\d{2})\/(\d{2})\/(20\d{2})$/);
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  const date = new Date(iso + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(iso) ? iso : null;
}

/**
 * Repère les lignes d’échéance sur le texte d’une page de relevé.
 * ECH PRÊT = candidat fort ; BPPF = indice à valider (faux positif possible).
 */
export function lireEcheancesReleve(texte: string, page: number): LigneEcheance[] {
  const lignes = lignesBancaires(texte).map((l) => l.trim()).filter(Boolean);
  const out: LigneEcheance[] = [];

  for (const ligne of lignes) {
    const source = normaliser(ligne);
    const dateMatch = ligne.match(/(\d{2}\/\d{2}\/20\d{2})/);

    const date = dateMatch ? parseDateFr(dateMatch[1]) : null;
    const brut = montantUnique(ligne);
    // Débit relevé souvent négatif → montant d’échéance = valeur absolue pour rattachement.
    const montantCentimes = brut == null ? null : Math.abs(brut);

    if (/\bECH(?:EANCE)?[. ]*(?:DE )?PRET\b/.test(source) || /\bECH\s+PRET\b/.test(source)) {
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
  const lignes = lignesBancaires(texte).map((l) => l.trim()).filter(Boolean);
  const out: LigneCommission[] = [];
  const motifs: { re: RegExp; variante: string }[] = [
    { re: /\bCOMMISSION(?:S)?\s+(?:D['’]?\s*)?INTERVENTION\b/, variante: "commission_intervention" },
    { re: /\bFRAIS\s+(?:D['’]?\s*)?INTERVENTION\b/, variante: "frais_intervention" },
    { re: /\bCOM\.?\s*INTERVENTION\b/, variante: "com_intervention_abrege" },
  ];

  for (const ligne of lignes) {
    const source = normaliser(ligne);
    for (const { re, variante } of motifs) {
      if (!re.test(source)) continue;
      const dateMatch = ligne.match(/(\d{2}\/\d{2}\/20\d{2})/);

      const brut = montantUnique(ligne);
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

export type OperationReleve = {
  revue?: "confirmer" | "ecarter";
  nature: string;
  date: string | null;
  centimes: number | null;
  extrait: string;
};

/** Une proposition par ligne. Les soldes et les montants ambigus restent hors calcul. */
export function operationsReleve(texte: string, page: number): OperationReleve[] {
  const operations: OperationReleve[] = [];
  for (const ligne of lignesBancaires(texte)) {
    const source = normaliser(ligne);
    const echeance = lireEcheancesReleve(ligne, page)[0];
    const commission = lireCommissionsIntervention(ligne, page)[0];
    let nature = "";
    if (/\b(REJET|IMPAYE)\b/.test(source)) nature = "Rejet possible";
    else if (commission) nature = "Commission d’intervention";
    else if (echeance) nature = echeance.fauxPositifPossible ? "BPPF à identifier" : "Échéance possible";
    else if (/\b(SALAIRE|PAIE)\b/.test(source)) nature = "Salaire possible";
    else if (/\bLOYER\b/.test(source)) nature = "Loyer possible";
    else if (/\bSOLDE\b/.test(source) && /[-−]\s*\d/.test(source)) nature = "Solde négatif";
    else if (/\bVIR(?:EMENT)?\b.*\b(LIVRET|EPARGNE)\b/.test(source)) nature = "Virement épargne";
    if (!nature) continue;
    const date = source.match(/\b\d{2}\/\d{2}\/20\d{2}\b/)?.[0];
    if (nature === "Salaire possible" && /\bDEBIT\b|[−-]\s*\d+[\d ]*[,.]\d{2}/.test(source)) nature = "Mouvement de paie à contrôler";
    operations.push({
      nature, date: date ? parseDateFr(date) : null,
      centimes: montantUnique(source),
      extrait: ligne.trim().slice(0, 240),
    });
  }
  return operations;
}

/** Récurrence indicative uniquement sur référence explicite, jamais sur montant seul. */
export function echeancesRecurrentes(lignes: {role:string; op:OperationReleve}[]) {
  const groupes = new Map<string, Set<string>>();
  for (const {role,op} of lignes) {
    if (op.revue === "ecarter" || op.nature !== "Échéance possible" || !op.date || !op.centimes) continue;
    const ref = normaliser(op.extrait).match(/\bPRET\s+([A-Z][A-Z0-9-]{2,}\d)\b/)?.[1];
    if (!ref) continue;
    const cle = [role,ref,op.centimes].join(":");
    const mois = groupes.get(cle) ?? new Set<string>();
    mois.add(op.date.slice(0,7));
    groupes.set(cle,mois);
  }
  return [...groupes].filter(([,mois]) => mois.size >= 2).map(([cle,mois]) => {
    const [role,reference,montant] = cle.split(":");
    return {role,reference,centimes:Number(montant),mois:[...mois].sort()};
  });
}
