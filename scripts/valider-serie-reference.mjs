/**
 * Validation (pas mise au point) — compare douze-mois.pdf à verite.json.
 * Usage : node scripts/valider-serie-reference.mjs
 * Ne lit aucune base ; ne crée aucun montant.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(root, "package.json"));
const pdfjs = await import(pathToFileURL(require.resolve("pdfjs-dist/legacy/build/pdf.mjs")).href);

const verite = JSON.parse(readFileSync(join(root, "fixtures/serie-reference-2025/verite.json"), "utf8"));
const data = new Uint8Array(readFileSync(join(root, "fixtures/serie-reference-2025/douze-mois.pdf")));

const normaliser = (texte) => texte.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase();
function montant(texte, libelle) {
  const valeurs = [...texte.matchAll(new RegExp(
    `^${libelle}[ \\t:]*[\\n]?[ \\t]*((?:\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+|\\d+)[,.]\\d{2})[ \\t]*(?:€|EUR)?[ \\t]*$`,
    "gm",
  ))].map((c) => Number(c[1].replace(/\s|[,.]/g, "")));
  const uniques = [...new Set(valeurs)];
  return uniques.length === 1 && Number.isSafeInteger(uniques[0]) ? uniques[0] : null;
}
function lire(texte, page) {
  const lignes = texte.split(/\r?\n/).map((l) => l.trim().replace(/\s+/g, " ")).join("\n");
  const source = normaliser(lignes);
  const personnes = [...lignes.matchAll(/^(?:Nom(?: et pr[eé]noms?)?|Salari[eé]|Titulaire)\s*:\s*([\p{L}\p{M} .’'-]+)$/gimu)]
    .map((t) => t[1].trim());
  const nom = [...new Set(personnes)].length === 1 ? personnes[0] : null;
  const periodes = [...source.matchAll(/^(?:PERIODE(?: DE PAIE)?\s*:?(?: DU)?|PAIE DU)\s*(?:\d{2}\/)?(0[1-9]|1[0-2])\/(20\d{2})(?=\s|$)/gm)]
    .map((t) => `${t[2]}-${t[1]}`);
  const unique = [...new Set(periodes)];
  return {
    page,
    titulaire: nom,
    mois: unique.length === 1 ? unique[0] : null,
    netVerse: montant(source, "NET (?:A PAYER(?: AU SALARIE)?|VERSE|PAYE)"),
    netAvantImpot: montant(source, "NET A PAYER AVANT (?:IMPOT(?: SUR LE REVENU)?|PAS)"),
  };
}

const doc = await pdfjs.getDocument({ data, disableWorker: true }).promise;
if (doc.numPages !== verite.pages.length) {
  console.error(`Pages PDF=${doc.numPages} ≠ verite=${verite.pages.length}`);
  process.exit(1);
}

let erreurs = 0;
for (let i = 1; i <= doc.numPages; i++) {
  const page = await doc.getPage(i);
  const content = await page.getTextContent();
  const texte = content.items.map((it) => ("str" in it ? it.str : "")).join("\n");
  const lu = lire(texte, i);
  const attendu = verite.pages.find((p) => p.page === i);
  const ok =
    attendu &&
    lu.mois === attendu.mois &&
    lu.titulaire === attendu.titulaire &&
    lu.netVerse === attendu.netVerse_centimes &&
    lu.netAvantImpot === attendu.netAvantImpot_centimes;
  if (!ok) {
    erreurs += 1;
    console.error("FAIL page", i, { lu, attendu });
  } else {
    console.log(`OK page ${i} ${lu.mois} netVerse=${lu.netVerse}`);
  }
}

if (erreurs) {
  console.error(`Échec : ${erreurs} page(s)`);
  process.exit(1);
}
console.log(`OK ${verite.pages.length}/12 — fixtures/serie-reference-2025`);
