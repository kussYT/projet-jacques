/**
 * Encours / rattachement prêt ↔ échéance / tableau (JACQ-36 · JACQ-37).
 * Point d’arrêt : pas de fusion silencieuse de prêts ambigus.
 */

export type PretEncours = {
  id: string;
  dossierId: string;
  code: string;
  libelle: string;
  creancier: string;
  mensualiteCentimes: number;
  capitalRestantCentimes: number | null;
  referenceOffre: string | null;
  tableauRecu: boolean;
  fichierTableauId: string | null;
};

export type StatutEcheance = "proposee" | "retenue" | "ecartee";

export type EcheanceDossier = {
  id: string;
  dossierId: string;
  pretId: string | null;
  date: string | null;
  montantCentimes: number | null;
  libelle: string;
  qualite: string;
  page: number;
  fichierId: string | null;
  statut: StatutEcheance;
  fauxPositifPossible: boolean;
  alerteAmbiguite: string | null;
};

export type DemandePiecePret = {
  id: string;
  dossierId: string;
  pretId: string;
  typePiece: "tableau_amortissement" | "offre_pret";
  statut: "ouverte" | "recue" | "fermee";
  detail: string | null;
};

const SEUIL_MENSUALITE_PROCHE_CENTIMES = 5000; // 50 €

/**
 * Indices de rattachement Jacques : mensualité proche, libellé, référence offre.
 * Si plusieurs prêts matchent → ambiguïté explicite (pas de fusion).
 */
export function proposerRattachement(
  echeance: Pick<EcheanceDossier, "montantCentimes" | "libelle">,
  prets: PretEncours[],
): { pretId: string | null; alerte: string | null; candidats: string[] } {
  if (echeance.montantCentimes == null || prets.length === 0) {
    return { pretId: null, alerte: "Aucun montant d’échéance — rattachement manuel requis.", candidats: [] };
  }

  const parMontant = prets.filter(
    (p) => Math.abs(p.mensualiteCentimes - echeance.montantCentimes!) <= SEUIL_MENSUALITE_PROCHE_CENTIMES,
  );

  const libelleN = echeance.libelle.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase();
  const parLibelle = prets.filter((p) => {
    const code = p.code.toUpperCase();
    const ref = (p.referenceOffre ?? "").toUpperCase();
    const contient = (id: string) => id.length > 0 && new RegExp(
      "(?:^|[^A-Z0-9-])" + id.replace(/[.*+?^\x24{}()|[\]\\]/g, "\\$&") + "(?=$|[^A-Z0-9-])",
    ).test(libelleN);
    return contient(code) || contient(ref);
  });

  if (parLibelle.length && (parLibelle.length > 1 || !parMontant.includes(parLibelle[0]))) {
    return { pretId: null, alerte: "Référence et montant à rapprocher manuellement.",
      candidats: [...new Set([...parLibelle, ...parMontant].map(p => p.id))] };
  }
  const scores = new Map<string, number>();
  for (const p of parMontant) scores.set(p.id, (scores.get(p.id) ?? 0) + 1);
  for (const p of parLibelle) scores.set(p.id, (scores.get(p.id) ?? 0) + 2);

  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  if (ranked.length === 0) {
    return {
      pretId: null,
      alerte: "Aucun prêt candidat — rattachement manuel à l’offre / tableau.",
      candidats: [],
    };
  }

  const topScore = ranked[0][1];
  const top = ranked.filter(([, s]) => s === topScore).map(([id]) => id);

  if (top.length > 1) {
    const codes = top.map((id) => prets.find((p) => p.id === id)?.code ?? id);
    return {
      pretId: null,
      alerte: `Ambiguïté : ${codes.join(" et ")} ont des indices proches — pas de fusion automatique. Choisir manuellement.`,
      candidats: top,
    };
  }

  if (parMontant.length > 1 && topScore === 1) {
    const codes = parMontant.map((p) => p.code);
    return {
      pretId: null,
      alerte: `Mensualités proches (${codes.join(", ")}) — ambiguïté affichée, fusion refusée.`,
      candidats: parMontant.map((p) => p.id),
    };
  }

  return { pretId: top[0], alerte: null, candidats: top };
}

/**
 * Réception d’une pièce liée à un prêt : ferme uniquement la demande de CE prêt
 * (JACQ-37 — pas de fermeture croisée).
 */
export function appliquerReceptionPiece(
  demandes: DemandePiecePret[],
  pretId: string,
  typePiece: DemandePiecePret["typePiece"],
): DemandePiecePret[] {
  return demandes.map((d) => {
    if (d.pretId === pretId && d.typePiece === typePiece && d.statut === "ouverte") {
      return { ...d, statut: "recue" as const };
    }
    return d;
  });
}

/** Déduplique plusieurs échéances mensuelles du même prêt (même montant ±1 ct). */
export function dedupliquerEcheancesMemePret(
  lignes: { pretId: string | null; montantCentimes: number | null; date: string | null }[],
): number {
  const vues = new Set<string>();
  let uniques = 0;
  for (const l of lignes) {
    if (!l.pretId || l.montantCentimes == null) {
      uniques += 1;
      continue;
    }
    const mois = l.date?.slice(0, 7) ?? "sans-date";
    const cle = `${l.pretId}:${l.montantCentimes}:${mois}`;
    if (vues.has(cle)) continue;
    vues.add(cle);
    uniques += 1;
  }
  return uniques;
}

export const euroCentimesPret = (centimes: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(centimes / 100);
