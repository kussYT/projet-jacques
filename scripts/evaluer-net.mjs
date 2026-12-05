import {
  interpreterPage,
  interpreterPageDocumentaire,
  TIMEOUT_INTERPRETATION_MS,
} from "../lib/interpretation-documentaire.ts";
import { comparerNet, lireNet } from "../lib/net-verifie.ts";

const corpus = {
  developpement: [
    { nom: "Net versé proche", texte: "FICHE FICTIVE\nNet à payer avant impôt : 2345,12 EUR\nNet versé : 2344,12 EUR", montant: 234512 },
    { nom: "Treizième mois", texte: "BULLETIN FICTIF DE DÉCEMBRE\n13e mois : 1550,00 EUR\nNet avant impôt : 3101,50 EUR\nNet versé : 3000,00 EUR", montant: 310150 },
    { nom: "Montant sur la ligne suivante", texte: "BULLETIN FICTIF\nNet à payer avant impôt\n2 148,06 €\nNet payé : 1980,05 EUR", montant: 214806 },
    { nom: "Absence", texte: "PAIE FICTIVE\nAbsence non rémunérée : 220,50 EUR\nNet à payer avant impôt sur le revenu : 1820,40 EUR", montant: 182040 },
  ],
  validation: [
    { nom: "Libellé PAS", texte: "SPÉCIMEN FICTIF\nNet à payer avant PAS : 2890,75 EUR\nNet versé : 2720,09 EUR", montant: 289075 },
    { nom: "Net fiscal et net avant impôt", texte: "SPÉCIMEN FICTIF\nNet imposable : 2950,42 EUR\nNet à payer avant impôt : 2 744,04 EUR\nNet payé : 2504,17 EUR", montant: 274404 },
    { nom: "Deux montants concurrents", texte: "SPÉCIMEN FICTIF\nNet avant impôt : 2430,00 EUR\nNet avant impôt : 3085,00 EUR", montant: null },
    { nom: "Montant illisible après OCR", texte: "SPÉCIMEN FICTIF\nNet à payer avant impôt : [illisible]\nNet versé : 1980,00 EUR", montant: null },
  ],
};

const modele = process.env.OLLAMA_MODELE_DOCUMENTS?.trim();
const groupe = process.argv[2] ?? "developpement";
const mode = process.argv[3] ?? "modele";
const lire = mode === "complet" ? interpreterPageDocumentaire : interpreterPage;
if (!modele || /cloud/i.test(modele) || !Object.hasOwn(corpus, groupe) || !["modele", "complet"].includes(mode)) {
  throw new Error("Indiquez le modèle Ollama local et le lot developpement ou validation.");
}

let erreurs = 0;
const compte = { exact: 0, incorrect: 0, a_verifier: 0, indisponible: 0 };
for (const cas of corpus[groupe]) {
  const depart = performance.now();
  const resultat = await lire(cas.texte, modele, AbortSignal.timeout(TIMEOUT_INTERPRETATION_MS));
  const duree = ((performance.now() - depart) / 1000).toFixed(2);
  const obtenu = lireNet(resultat)?.montant ?? null;
  const verdict = resultat.etat === "indisponible" ? "indisponible" : comparerNet(cas.montant, obtenu);
  compte[verdict]++;
  if (verdict !== "exact") erreurs++;
  console.log(`${cas.nom} — ${verdict} (attendu : ${cas.montant}, proposé : ${obtenu}, ${duree} s)`);
}
console.log(modele, groupe, mode, compte);
if (erreurs) process.exitCode = 1;
