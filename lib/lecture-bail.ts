/**
 * Extraction déterministe bail locatif fictif / OCR (JACQ chantier docs réels).
 * Ne jamais inventer un montant ambigu.
 */

import type { PageLue } from "./lecture-dossier";

const normaliser = (texte: string) =>
  texte.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase();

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

/** Premier montant sur la ligne d’ancre uniquement (évite charges voisines). */
function montantSurLigne(source: string, ancre: RegExp): number | null {
  const candidats: number[] = [];
  for (const ligne of source.split(/\n/)) {
    if (!ancre.test(ligne)) continue;
    const apres = ligne.replace(ancre, " ");
    const m = apres.match(/((?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)(?:[,.]\d{2})?)/);
    if (!m) continue;
    const v = parseMontant(m[1]);
    if (v != null && v >= 50_00 && v <= 50_000_00) candidats.push(v);
  }
  const uniques = [...new Set(candidats)];
  return uniques.length === 1 ? uniques[0] : null;
}

function capturerLabel(bloc: string, labels: string[]): string | null {
  for (const label of labels) {
    const m = bloc.match(new RegExp(`^${label}\\s*[:\\-]\\s*(.+)$`, "imu"));
    const v = m?.[1]?.trim();
    if (v && !/^\[?\s*ILLISIBLE/i.test(v) && !/\?{2,}/.test(v)) return v.slice(0, 200);
  }
  return null;
}

export function lireBail(texte: string, page: number, methode: PageLue["methode"]): PageLue {
  const lignes = texte.split(/\r?\n/).map((l) => l.trim().replace(/\s+/g, " ")).filter(Boolean);
  const bloc = lignes.join("\n");
  const source = normaliser(bloc);

  const loyer = montantSurLigne(source, /\bLOYER(?:\s+MENSUEL)?(?:\s+HORS\s+CHARGES|\s+HC)?\b/)
    ?? montantSurLigne(source, /\bLOYER\b/);
  const charges = montantSurLigne(source, /\bCHARGES(?:\s+LOCATIVES)?(?:\s+MENSUELLES?)?\b/)
    ?? montantSurLigne(source, /(?<!HORS\s)\bCHARGES?\b/);
  const duree = capturerLabel(bloc, ["DUREE", "DURÉE", "DUREE DU BAIL", "DURÉE DU BAIL"])
    ?? source.match(/\bDUREE(?:\s+DU\s+BAIL)?\s*[:\-]?\s*([^\n]{3,40})/)?.[1]?.trim()
    ?? null;
  const titulaire = capturerLabel(bloc, ["LOCATAIRE", "PRENEUR", "TITULAIRE"])
    ?? capturerLabel(source, ["LOCATAIRE", "PRENEUR", "TITULAIRE"]);

  const manquants: string[] = [];
  if (loyer == null) manquants.push("loyerMensuel");
  if (!titulaire) manquants.push("titulaire");

  return {
    page,
    methode,
    titulaire,
    mois: null,
    netVerse: null,
    netAvantImpot: null,
    loyerMensuel: loyer,
    chargesLocatives: charges,
    dureeBail: duree ? normaliser(duree).slice(0, 80) : null,
    champsManquants: manquants.length ? manquants : undefined,
  };
}
