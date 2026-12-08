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
    if (v && !/ILLISIBLE|\?{2,}/i.test(v)) {
      const nettoye = v.replace(/[^ \p{L}\p{M}0-9'’.-]/gu, " ").replace(/\s+/g, " ").trim();
      if (nettoye.length >= 2) return nettoye.slice(0, 160);
    }
  }
  return null;
}

function parseMontant(brut: string): number | null {
  const nettoye = brut.replace(/€/g, "").replace(/\bEUR(?:OS)?\b/gi, "").replace(/[\u00a0\u202f]/g, " ").trim();
  if (!/^(?:\d{1,3}(?: \d{3})+|\d+)(?:[,.]\d{2})?$/.test(nettoye)) return null;
  if (/[,.]\d{2}$/.test(nettoye)) {
    const centimes = Number(nettoye.replace(/\s|[,.]/g, ""));
    return Number.isSafeInteger(centimes) && centimes >= 0 ? centimes : null;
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

function civiliteNom(source: string): string | null {
  const m = source.match(/\b(?:MONSIEUR|MADAME|MADEMOISELLE|MME|MLLE|MR\.?)\s+([\p{L}\p{M}]+(?:\s+[\p{L}\p{M}]+){0,3})\b/iu);
  const v = m?.[1]?.trim();
  if (!v || /^(ALLOCATAIRE|CAF|LE|LA)$/i.test(v)) return null;
  return v;
}

export function lireCaf(texte: string, page: number, methode: PageLue["methode"]): PageLue {
  const source = normaliser(texte);
  const titulaire = capturer(texte, ["Allocataire", "Nom", "Titulaire", "Bénéficiaire", "Beneficiaire"])
    ?? capturer(source, ["ALLOCATAIRE", "NOM", "TITULAIRE", "BENEFICIAIRE"])
    ?? civiliteNom(source);
  // N° allocataire présent mais pas un nom — ne pas l’utiliser comme titulaire.
  const numero = source.match(/\bN(?:°|O)?\s*ALLOCATAIRE\s*[:\-]?\s*(\d{5,})/);
  const manquants: string[] = [];
  if (!titulaire) manquants.push("titulaire");
  if (!numero) manquants.push("numeroAllocataire");
  return {
    page, methode, titulaire, mois: null, netVerse: null, netAvantImpot: null,
    champsManquants: manquants.length ? manquants : undefined,
  };
}

export function lireLivret(texte: string, page: number, methode: PageLue["methode"]): PageLue {
  const source = normaliser(texte);
  const epoux = capturer(texte, ["Époux", "Epoux", "Conjoint"])
    ?? capturer(source, ["EPOUX", "CONJOINT"]);
  const epouse = capturer(texte, ["Épouse", "Epouse"])
    ?? capturer(source, ["EPOUSE"]);
  const nom = capturer(texte, ["Nom"]) ?? capturer(source, ["NOM"]);
  const prenoms = capturer(texte, ["Prénoms", "Prénom", "Prenoms", "Prenom"])
    ?? capturer(source, ["PRENOMS", "PRENOM"]);
  let titulaire: string | null = null;
  if (epoux && epouse && normaliser(epoux) !== normaliser(epouse)) {
    // Deux conjoints distincts → ne pas fusionner silencieusement.
    titulaire = null;
  } else if (epoux) titulaire = epoux;
  else if (epouse) titulaire = epouse;
  else if (nom && prenoms) titulaire = `${prenoms} ${nom}`.trim();
  else titulaire = nom ?? prenoms ?? civiliteNom(source);

  const manquants = titulaire ? undefined : ["titulaire"];
  return {
    page, methode, titulaire, mois: null, netVerse: null, netAvantImpot: null, champsManquants: manquants,
  };
}

export function lireCadastreOuPlan(texte: string, page: number, methode: PageLue["methode"]): PageLue {
  const source = normaliser(texte);
  const parcelle = capturer(texte, ["Parcelle", "Référence cadastrale", "Reference cadastrale", "Section"])
    ?? capturer(source, ["PARCELLE", "REFERENCE CADASTRALE", "SECTION"]);
  // « SECTION AB » / « SECTION A N° 12 »
  const section = source.match(/\bSECTION\s+([A-Z]{1,3})(?:\s*(?:N(?:°|O)?|NUMERO)?\s*([0-9]{1,5}))?/);
  const ref = parcelle
    ?? (section ? `SECTION ${section[1]}${section[2] ? ` ${section[2]}` : ""}` : null)
    ?? source.match(/\b(?:PARCELLE|FEUILLE)\s*[:\-]?\s*([A-Z0-9 \-\/]{1,20})/)?.[1]?.trim()
    ?? null;
  const coherent = !ref || /^[A-Z0-9 \-\/]{1,40}$/i.test(ref);
  const manquants = coherent && ref ? undefined : ["parcelle"];
  return {
    page,
    methode,
    titulaire: coherent ? ref : null,
    mois: null,
    netVerse: null,
    netAvantImpot: null,
    champsManquants: manquants,
  };
}

export function lireFacture(texte: string, page: number, methode: PageLue["methode"]): PageLue {
  const source = normaliser(texte);
  const titulaire = capturer(texte, ["Client", "Titulaire", "Nom"])
    ?? capturer(source, ["CLIENT", "TITULAIRE", "NOM"])
    ?? civiliteNom(source);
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
