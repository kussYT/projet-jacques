/**
 * Lecture identité (CNI / titre) — PDF ou image OCR, fixtures fictives.
 * Pas d'invention : ambigu → null + champsManquants.
 */

import type { PageLue } from "./lecture-dossier";

const normaliser = (texte: string) =>
  texte.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase();

function capturer(source: string, labels: string[]): string | null {
  for (const label of labels) {
    const m = source.match(new RegExp(`(?:^|\\n)${label}\\s*[:\\-./]?\\s*([^\\n]{2,80})`, "imu"));
    const v = m?.[1]?.trim();
    if (v && !/ILLISIBLE|\?{2,}|^[^A-Za-zÀ-ü]{0,2}$/i.test(v)) {
      const nettoye = v.replace(/\s+/g, " ").replace(/[^ \p{L}\p{M}'’-]/gu, " ").trim();
      if (nettoye.length >= 2) return nettoye.slice(0, 120);
    }
  }
  return null;
}

/** Lignes type MRZ (beaucoup de `<`, longueur stable). */
function lignesMrz(source: string): string[] {
  return source
    .split(/\n/)
    .map((l) => l.replace(/\s+/g, "").toUpperCase().replace(/[^A-Z0-9<]/g, ""))
    .filter((l) => l.length >= 28 && (l.includes("<<") || /^ID[A-Z]{3}/.test(l) || (l.match(/</g) || []).length >= 4));
}

/** MRZ fictive / réelle partielle — extrait nom/prénom si ligne noms stable. */
function lireMrz(source: string): { nom: string; prenom: string } | null {
  const lignes = lignesMrz(source);
  if (!lignes.length) return null;
  for (const ligne of lignes) {
    const noms = ligne.match(/([A-Z]{2,})<<([A-Z]{2,})/);
    if (noms && noms[1].length >= 2 && noms[2].length >= 2
      && !/^(ID|FRA|USA|GBR|BEL)$/.test(noms[1])) {
      return { nom: noms[1], prenom: noms[2] };
    }
    // OCR bruité : « NOM<PRENOM » ou « NOM<<<PRENOM » avec un seul < parfois doublé.
    const flou = ligne.match(/([A-Z]{3,})<{1,3}([A-Z]{3,})/);
    if (flou && !/^(IDFRA|FRANCE|REPUBLIQUE)$/.test(flou[1])) {
      return { nom: flou[1], prenom: flou[2] };
    }
  }
  const idx = source.toUpperCase().search(/IDFRA|ID<<</);
  if (idx >= 0) {
    const suite = normaliser(source.slice(idx, idx + 220)).replace(/\s+/g, "");
    const noms = suite.match(/([A-Z]{2,})<<([A-Z]{2,})/)
      ?? suite.match(/([A-Z]{3,})<{1,3}([A-Z]{3,})/);
    if (noms) return { nom: noms[1], prenom: noms[2] };
  }
  return null;
}

function dateValideJJMMAA(jjmmaa: string): boolean {
  if (!/^\d{6}$/.test(jjmmaa)) return false;
  const jj = Number(jjmmaa.slice(0, 2));
  const mm = Number(jjmmaa.slice(2, 4));
  return jj >= 1 && jj <= 31 && mm >= 1 && mm <= 12;
}

/** Contrôle sommaire MRZ (présence + format date naissance si lisible). */
function mrzCoherente(source: string): boolean {
  const lignes = lignesMrz(source);
  if (!lignes.length) return false;
  for (const l of lignes) {
    const dates = l.match(/\d{6}/g) || [];
    if (dates.some(dateValideJJMMAA)) return true;
  }
  return lignes.some((l) => /IDFRA|[A-Z]{2,}<<[A-Z]{2,}/.test(l));
}

export function suggestionRoleDepuisTexte(texte: string): PageLue["suggestionRole"] {
  const source = normaliser(texte);
  const mme = /\b(?:MME|MADAME|MLLE|MADEMOISELLE)\b/.test(source);
  const mr = /\b(?:\bMR\.?\b|MONSIEUR|\bM\.\s)/.test(source) || /\bSEXE\s*[:\-]?\s*M\b/.test(source);
  if (mme || mr) return "emprunteur";
  return null;
}

export function lireIdentite(texte: string, page: number, methode: PageLue["methode"]): PageLue {
  const lignes = texte.split(/\r?\n/).map((l) => l.trim().replace(/\s+/g, " ")).filter(Boolean);
  const bloc = lignes.join("\n");
  const source = normaliser(bloc);

  const mrz = lireMrz(source);
  const mrzOk = mrzCoherente(source);
  const nom = capturer(bloc, ["Nom", "NOM", "Name", "Nom/Name"])
    ?? capturer(source, ["NOM", "NAME", "NOM/NAME"])
    ?? (mrzOk ? mrz?.nom ?? null : null);
  const prenom = capturer(bloc, ["Prénoms", "Prénom", "Given names", "Prenoms", "Prenom", "Given Names"])
    ?? capturer(source, ["PRENOMS", "PRENOM", "GIVEN NAMES", "GIVENNAMES"])
    ?? (mrzOk ? mrz?.prenom ?? null : null);

  // Si NOM + PRENOM OCR partiels trop courts / bruit → null.
  const nomOk = nom && nom.length >= 2 && !/^(NOM|NAME|NE|NEE)$/i.test(nom);
  const prenomOk = prenom && prenom.length >= 2 && !/^(PRENOM|PRENOMS)$/i.test(prenom);

  const titulaire = nomOk && prenomOk ? `${prenom} ${nom}`.replace(/\s+/g, " ").trim()
    : nomOk ? nom
    : prenomOk ? prenom
    : null;

  const manquants: string[] = [];
  if (!titulaire) manquants.push("titulaire");
  if (!mrzOk && /IDFRA|<<</.test(source)) manquants.push("mrz");

  return {
    page,
    methode,
    titulaire,
    mois: null,
    netVerse: null,
    netAvantImpot: null,
    suggestionRole: suggestionRoleDepuisTexte(texte),
    champsManquants: manquants.length ? manquants : undefined,
  };
}
