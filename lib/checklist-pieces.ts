import { facesIdentite } from "./identite";
import { pieceCDI } from "./dossier";
import type { RolePersonne } from "./personnes";

export type SlotPiece = {
  cle: string;
  libelle: string;
  role: RolePersonne;
  categorie: string;
  /** Mois YYYY-MM pour un bulletin ciblé, sinon null. */
  mois: string | null;
  obligatoire: boolean;
};

/**
 * Hypothèse H-déc (non validée par Jacques) : date d’étude = référence fournie
 * (ouverture / première collecte). Trois derniers mois civils + décembre N−1,
 * dédupliqués (R1/R2 hypothèses).
 */
export function moisBulletinsSalaries(referenceISO: string): string[] {
  const [anneeRef, moisRef] = referenceISO.split("-").map(Number);
  if (!anneeRef || !moisRef) return [];
  const derniers: string[] = [];
  for (let i = 1; i <= 3; i++) {
    const date = new Date(Date.UTC(anneeRef, moisRef - 1 - i, 1));
    derniers.push(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  const decembre = `${anneeRef - 1}-12`;
  return [...new Set([decembre, ...derniers])].sort();
}

export function libelleMoisCourt(mois: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    month: "long", year: "numeric", timeZone: "UTC",
  }).format(new Date(`${mois}-01T00:00:00Z`));
}

type EntreeChecklist = {
  role: RolePersonne;
  situation: string | null;
  debutCdi: string | null;
  comptes?: number;
  credits?: number;
};

/**
 * Liste de pièces par personne (JACQ-21) + décembre / trois derniers (JACQ-22).
 * Pièces communes (avis) une seule fois via role `commun`.
 */
export function checklistPieces(
  entrees: EntreeChecklist[],
  referenceISO: string,
  options: { avisCommun?: boolean } = {},
): SlotPiece[] {
  const slots: SlotPiece[] = [];
  const avisCommun = options.avisCommun ?? entrees.length > 1;

  for (const entree of entrees) {
    const prefix = entree.role === "coemprunteur" ? "co_" : "";
    const qui = entree.role === "coemprunteur" ? "Co-emprunteur" : "Emprunteur";

    for (const [face, libelle] of Object.entries(facesIdentite)) {
      slots.push({
        cle: `${prefix}${face}`,
        libelle: `${libelle} · ${qui}`,
        role: entree.role,
        categorie: face,
        mois: null,
        obligatoire: true,
      });
    }

    slots.push({
      cle: `${prefix}domicile`,
      libelle: `Justificatif de domicile · ${qui}`,
      role: entree.role,
      categorie: "domicile",
      mois: null,
      obligatoire: true,
    });

    const salarie = entree.situation === "salarie" || entree.situation === "cdi";
    if (salarie) {
      for (const mois of moisBulletinsSalaries(referenceISO)) {
        slots.push({
          cle: `${prefix}bulletin_${mois}`,
          libelle: `Bulletin · ${libelleMoisCourt(mois)} · ${qui}`,
          role: entree.role,
          categorie: "salaire",
          mois,
          obligatoire: true,
        });
      }
    }

    if (!avisCommun) {
      const annee = Number(referenceISO.slice(0, 4));
      for (const offset of [1, 2]) {
        slots.push({
          cle: `${prefix}avis_${annee - offset}`,
          libelle: `Avis fiscal ${annee - offset} · ${qui}`,
          role: entree.role,
          categorie: "impots",
          mois: null,
          obligatoire: true,
        });
      }
    }

    if (entree.situation === "cdi" && entree.debutCdi) {
      const piece = pieceCDI(entree.debutCdi, entree.role === "coemprunteur", referenceISO);
      if (piece === "contrat" || piece === "contrat_co") {
        slots.push({
          cle: `${prefix}contrat`,
          libelle: `Contrat de travail · ${qui}`,
          role: entree.role,
          categorie: piece,
          mois: null,
          obligatoire: true,
        });
      }
    }

    const comptes = Math.max(0, entree.comptes ?? 1);
    for (let i = 1; i <= comptes; i++) {
      for (let j = 1; j <= 3; j++) {
        slots.push({
          cle: `${prefix}releve_${i}_${j}`,
          libelle: `Relevé bancaire ${j}/3 · compte ${i} · ${qui}`,
          role: entree.role,
          categorie: "banque",
          mois: null,
          obligatoire: true,
        });
      }
    }
  }

  if (avisCommun && entrees.length > 0) {
    const annee = Number(referenceISO.slice(0, 4));
    for (const offset of [1, 2]) {
      slots.push({
        cle: `commun_avis_${annee - offset}`,
        libelle: `Avis fiscal ${annee - offset} · foyer (commun)`,
        role: "commun",
        categorie: "impots",
        mois: null,
        obligatoire: true,
      });
    }
  }

  const credits = Math.max(0, ...entrees.map((e) => e.credits ?? 0));
  for (let i = 1; i <= credits; i++) {
    slots.push({
      cle: `credit_${i}`,
      libelle: `Tableau d’amortissement · crédit ${i}`,
      role: "commun",
      categorie: "credits",
      mois: null,
      obligatoire: true,
    });
  }

  return slots;
}
