import { interpreterPage } from "../lib/interpretation-documentaire.ts";
import { comparerNet, lireNet } from "../lib/net-verifie.ts";

const corpus = {
  developpement: [
    { nom: "Net versé proche", texte: "FICHE FICTIVE\nNet à payer avant impôt : 2345,12 EUR\nNet versé : 2344,12 EUR", montant: 234512 },
    { nom: "Treizième mois", texte: "BULLETIN FICTIF DE DÉCEMBRE\n13e mois : 1550,00 EUR\nNet avant impôt : 3101,50 EUR\nNet versé : 3000,00 EUR", montant: 310150 },
    { nom: "Absence", texte: "PAIE FICTIVE\nAbsence non rémunérée : 220,50 EUR\nNet à payer avant impôt sur le revenu : 1820,40 EUR", montant: 182040 },
  ],
  validation: [
    { nom: "Libellé PAS", texte: "SPÉCIMEN FICTIF\nNet à payer avant PAS : 2890,75 EUR\nNet versé : 2720,09 EUR", montant: 289075 },
    { nom: "Montant illisible après OCR", texte: "SPÉCIMEN FICTIF\nNet à payer avant impôt : [illisible]\nNet versé : 1980,00 EUR", montant: null },
  ],
};

const modele = process.env.OLLAMA_MODELE_DOCUMENTS?.trim();
const groupe = process.argv[2] ?? "developpement";
if (!modele || /cloud/i.test(modele) || !Object.hasOwn(corpus, groupe)) {
  throw new Error("Indiquez le modèle Ollama local et le lot developpement ou validation.");
}

let erreurs = 0;
const compte = { exact: 0, incorrect: 0, a_verifier: 0, indisponible: 0 };
for (const cas of corpus[groupe]) {
  const resultat = await interpreterPage(cas.texte, modele, AbortSignal.timeout(45_000));
  const obtenu = lireNet(resultat)?.montant ?? null;
  const verdict = resultat.etat === "indisponible" ? "indisponible" : comparerNet(cas.montant, obtenu);
  compte[verdict]++;
  if (verdict !== "exact") erreurs++;
  console.log(`${cas.nom} — ${verdict} (attendu : ${cas.montant}, proposé : ${obtenu})`);
}
console.log(modele, groupe, compte);
if (erreurs) process.exitCode = 1;
