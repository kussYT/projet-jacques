/**
 * Extracteurs légers CAF / livret / cadastre / plan / facture — déterministes.
 */

import type { PageLue, TypePieceAnalyse } from "./lecture-dossier";

const normaliser = (texte: string) =>
  texte.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase();

function capturer(source: string, labels: string[]): string | null {
  for (const label of labels) {
    const m = source.match(new RegExp(`(?:^|\\n)${label}\\s*[:\\-]\\s*([^\\n]{2,120})`, "imu"));
    const v = m?.[1]?.trim();
    if (v && !/ILLISIBLE|\?{2,}/i.test(v)) return v.slice(0, 160);
  }
  return null;
}

function parseMontant(brut: string): number | null {
  const nettoye = brut.replace(/[€EUR\u00a0\u202f]/gi, "").trim();
  if (!/^(?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)(?:[,.]\d{2})?$/.test(nettoye)) return null;
  if (/[,.]\d{2}$/.test(nettoye)) {
    const v = Number(nettoye.replace(/\s/g, "").replace(",", "."));
    return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) : null;
  }
  const euros = Number(nettoye.replace(/\s/g, ""));
  return Number.isSafeInteger(euros) && euros >= 0 ? euros * 100 : null;
}

function montantVoisin(source: string, ancre: RegExp): number | null {
  const lignes = source.split(/\n/);
  const candidats: number[] = [];
  for (let i = 0; i < lignes.length; i++) {
    if (!ancre.test(lignes[i])) continue;
    const fenetre = [lignes[i], lignes[i + 1] ?? ""].join(" ");
    for (const m of fenetre.matchAll(/((?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)(?:[,.]\d{2})?)/g)) {
      const v = parseMontant(m[1]);
      if (v != null && v > 0) candidats.push(v);
    }
  }
  const uniques = [...new Set(candidats)];
  return uniques.length === 1 ? uniques[0] : null;
}

export function lireCaf(texte: string, page: number, methode: PageLue["methode"]): PageLue {
  const source = normaliser(texte);
  const titulaire = capturer(texte, ["Allocataire", "Nom", "Titulaire"])
    ?? capturer(source, ["ALLOCATAIRE", "NOM", "TITULAIRE"]);
  const manquants = titulaire ? undefined : ["titulaire"];
  return {
    page, methode, titulaire, mois: null, netVerse: null, netAvantImpot: null, champsManquants: manquants,
  };
}

export function lireLivret(texte: string, page: number, methode: PageLue["methode"]): PageLue {
  const source = normaliser(texte);
  const titulaire = capturer(texte, ["Époux", "Epoux", "Épouse", "Epouse", "Nom"])
    ?? capturer(source, ["EPOUX", "EPOUSE", "NOM"]);
  const manquants = titulaire ? undefined : ["titulaire"];
  return {
    page, methode, titulaire, mois: null, netVerse: null, netAvantImpot: null, champsManquants: manquants,
  };
}

export function lireCadastreOuPlan(texte: string, page: number, methode: PageLue["methode"]): PageLue {
  const source = normaliser(texte);
  const parcelle = capturer(texte, ["Parcelle", "Référence cadastrale", "Reference cadastrale", "Section"])
    ?? capturer(source, ["PARCELLE", "REFERENCE CADASTRALE", "SECTION"]);
  const manquants = parcelle ? undefined : ["parcelle"];
  return {
    page,
    methode,
    titulaire: parcelle,
    mois: null,
    netVerse: null,
    netAvantImpot: null,
    champsManquants: manquants,
  };
}

export function lireFacture(texte: string, page: number, methode: PageLue["methode"]): PageLue {
  const source = normaliser(texte);
  const titulaire = capturer(texte, ["Client", "Titulaire", "Nom"])
    ?? capturer(source, ["CLIENT", "TITULAIRE", "NOM"]);
  const montant = montantVoisin(source, /\b(?:MONTANT|TOTAL|TTC)\b/);
  const manquants: string[] = [];
  if (!titulaire) manquants.push("titulaire");
  return {
    page,
    methode,
    titulaire,
    mois: null,
    netVerse: montant,
    netAvantImpot: null,
    champsManquants: manquants.length ? manquants : undefined,
  };
}

export function lirePieceDiverse(
  type: TypePieceAnalyse,
  texte: string,
  page: number,
  methode: PageLue["methode"],
): PageLue | null {
  switch (type) {
    case "caf": return lireCaf(texte, page, methode);
    case "livret": return lireLivret(texte, page, methode);
    case "cadastre":
    case "plan":
      return lireCadastreOuPlan(texte, page, methode);
    case "facture": return lireFacture(texte, page, methode);
    default: return null;
  }
}
