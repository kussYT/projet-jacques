/**
 * Lecture identité (CNI / titre) — PDF ou image OCR, fixtures fictives.
 * Pas d'invention : ambigu → null + champsManquants.
 */

import type { PageLue } from "./lecture-dossier";

const normaliser = (texte: string) =>
  texte.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase();

function capturer(source: string, labels: string[]): string | null {
  for (const label of labels) {
    const m = source.match(new RegExp(`(?:^|\\n)${label}\\s*[:\\-]?\\s*([^\\n]{2,80})`, "imu"));
    const v = m?.[1]?.trim();
    if (v && !/ILLISIBLE|\?{2,}/i.test(v)) return v.replace(/\s+/g, " ").slice(0, 120);
  }
  return null;
}

/** MRZ fictive type IDFRA… — extrait nom/prénom si ligne stable. */
function lireMrz(source: string): { nom: string; prenom: string } | null {
  const lignes = source.split(/\n/).map((l) => l.replace(/\s+/g, "").toUpperCase());
  const mrz = lignes.find((l) => /^IDFRA[A-Z0-9<]{20,}$/.test(l) || /^[A-Z]{2}FRA[A-Z0-9<]{20,}$/.test(l));
  if (!mrz) return null;
  // Format simplifié IDFRA + numéro + << + NOM<<PRENOM
  const suite = lignes[lignes.indexOf(mrz) + 1] ?? "";
  const corps = `${mrz}${suite}`;
  const noms = corps.match(/<<([A-Z]+)<<([A-Z]+)/);
  if (!noms) return null;
  return { nom: noms[1], prenom: noms[2] };
}

export function suggestionRoleDepuisTexte(texte: string): PageLue["suggestionRole"] {
  const source = normaliser(texte);
  const mme = /\b(?:MME|MADAME|MLLE|MADEMOISELLE)\b/.test(source);
  const mr = /\b(?:\bMR\.?\b|MONSIEUR|\bM\.\s)/.test(source) || /\bSEXE\s*[:\-]?\s*M\b/.test(source);
  // Suggestion informative seulement — le rôle reste un choix humain.
  if (mme || mr) return "emprunteur";
  return null;
}

export function lireIdentite(texte: string, page: number, methode: PageLue["methode"]): PageLue {
  const lignes = texte.split(/\r?\n/).map((l) => l.trim().replace(/\s+/g, " ")).filter(Boolean);
  const bloc = lignes.join("\n");
  const source = normaliser(bloc);

  const mrz = lireMrz(source);
  const nom = capturer(bloc, ["Nom", "NOM", "Name"])
    ?? capturer(source, ["NOM", "NAME"])
    ?? mrz?.nom
    ?? null;
  const prenom = capturer(bloc, ["Prénoms", "Prénom", "Given names", "Prenoms", "Prenom"])
    ?? capturer(source, ["PRENOMS", "PRENOM", "GIVEN NAMES"])
    ?? mrz?.prenom
    ?? null;
  const titulaire = nom && prenom ? `${prenom} ${nom}`.replace(/\s+/g, " ").trim()
    : nom || prenom || null;

  const manquants: string[] = [];
  if (!titulaire) manquants.push("titulaire");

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
