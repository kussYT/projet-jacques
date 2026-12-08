import test from "node:test";
import assert from "node:assert/strict";
import { lireChamps, preuveBulletin, lectureNativeSuffisante } from "./lecture-dossier.ts";
import { lireBail } from "./lecture-bail.ts";
import { lireIdentite } from "./lecture-identite.ts";
import { lireCompromis } from "./compromis.ts";
import { lireCaf, lireLivret, lireCadastreOuPlan } from "./lecture-pieces-diverses.ts";
import { detecterTypeDocument, fusionnerTextesOcr } from "./ocr-pretraitement.ts";

const bulletinJordan = `
BULLETIN DE PAIE — SPECIMEN FICTIF
Employeur : ATELIER FICTIF SAS
Salarié : Jordan Leroy
Période de paie : 01/01/2026

Salaire brut : 3 400,00
Net imposable : 2 200,00
Cumul annuel net imposable : 2 200,00
Net à payer avant impôt sur le revenu : 2 200,00
Net versé : 2 070,00
`;

const bulletinOcrReelLike = `
BULLETIN DE PAIE SPECIMEN
PERIODE : 03/2025
M. Camille Martin
Matricule
Camille Martin
Salaire brut 3 100,00
Net imposable
2 050,50
Net à payer avant impôt 2 050,50
Net versé 1 980,00
`;

const bulletinMoisLitteral = `
Bulletin fictif
Période mars 2024
Salarié : Alex Moreau
Net avant impôt : 2 450,67
Net versé : 2 300,00
`;

const avisCommun = `
AVIS D'IMPOT SUR LES REVENUS — SPECIMEN FICTIF
Titulaire : Camille Martin et Jordan Leroy
Annee des revenus : 2024

Revenus globaux : 52 400,00
Revenu fiscal de reference : 48 120,00
`;

const avisFragmente = `
AVIS D IMPOT SUR LES REVENUS 2023 SPECIMEN
REVENU FISCAL
DE REFERENCE
41 250,00
REVENUS GLOBAUX
44 100,00
`;

test("lireChamps extrait net imposable + cumul", () => {
  const page = lireChamps(bulletinJordan, 1, "PDF");
  assert.equal(page.titulaire, "Jordan Leroy");
  assert.equal(page.mois, "2026-01");
  assert.equal(page.netImposable, 220000);
  assert.equal(page.cumulAnnuel, 220000);
  assert.equal(page.netAvantImpot, 220000);
});

test("lireChamps lit revenus globaux sur avis", () => {
  const page = lireChamps(avisCommun, 2, "PDF");
  assert.equal(page.revenusGlobaux, 5240000);
  assert.equal(page.anneeFiscale, 2024);
  assert.equal(page.revenuFiscalReference, 4812000);
});

test("bulletin OCR-like : PERIODE + titulaire + net imposable voisin", () => {
  const page = lireChamps(bulletinOcrReelLike, 1, "OCR", { typePiece: "bulletin" });
  assert.equal(page.mois, "2025-03");
  assert.equal(page.titulaire, "Camille Martin");
  assert.equal(page.netImposable, 205050);
  assert.equal(page.netAvantImpot, 205050);
});

test("bulletin mois littéral", () => {
  const page = lireChamps(bulletinMoisLitteral, 1, "PDF", { typePiece: "bulletin" });
  assert.equal(page.mois, "2024-03");
  assert.equal(page.titulaire, "Alex Moreau");
});

test("bulletin PERIODE : mois + année + civilité", () => {
  const texte = `
BULLETIN DE PAIE SPECIMEN
PERIODE : DECEMBRE 2025
MONSIEUR Jordan Leroy
Matricule : 12345
Net à payer avant impôt : 2 100,00
Net imposable
2 150,00
Net versé : 2 000,00
`;
  const page = lireChamps(texte, 1, "OCR", { typePiece: "bulletin" });
  assert.equal(page.mois, "2025-12");
  assert.equal(page.titulaire, "Jordan Leroy");
  assert.equal(page.netImposable, 215000);
  assert.equal(page.motifRevueRevenu, false);
});

test("fiscal ne pose pas de mois bulletin", () => {
  const page = lireChamps(avisFragmente, 1, "OCR", { typePiece: "fiscal" });
  assert.equal(page.mois, null);
  assert.equal(page.revenuFiscalReference, 4125000);
});

test("avis fragmenté RFR multi-lignes", () => {
  const page = lireChamps(avisFragmente, 1, "OCR", { typePiece: "fiscal" });
  assert.equal(page.anneeFiscale, 2023);
  assert.equal(page.revenuFiscalReference, 4125000);
  assert.equal(page.revenusGlobaux, 4410000);
});

test("motifRevueRevenu restreint hors bulletin", () => {
  const facture = "FACTURE FREE FICTIVE\nPrime de bienvenue\nTotal : 19,99";
  const page = lireChamps(facture, 1, "OCR", { typePiece: "facture" });
  assert.equal(page.motifRevueRevenu, false);
  const bulletin = lireChamps(`${bulletinJordan}\nPrime : 100,00`, 1, "PDF", { typePiece: "bulletin" });
  assert.equal(bulletin.motifRevueRevenu, true);
});

test("lectureNativeSuffisante si nets déjà lus", () => {
  const page = lireChamps(bulletinJordan, 1, "PDF");
  assert.equal(lectureNativeSuffisante({ ...page, titulaire: null, mois: null }, bulletinJordan), true);
});

test("preuveBulletin rattache janvier au co-emprunteur seulement", () => {
  const lot = {
    nom: "Camille Martin",
    annee: 2026,
    nomCoemprunteur: "Jordan Leroy",
    fichiers: [
      {
        id: "f-camille",
        type: "bulletin",
        nom: "camille-2026-01.pdf",
        personneRole: "emprunteur",
        pages: [lireChamps(bulletinJordan.replace("Jordan Leroy", "Camille Martin"), 1, "PDF")],
      },
      {
        id: "f-jordan",
        type: "bulletin",
        nom: "jordan-2026-01.pdf",
        personneRole: "coemprunteur",
        pages: [lireChamps(bulletinJordan, 1, "PDF")],
      },
    ],
  };
  const preuve = preuveBulletin(lot, "coemprunteur", "2026-01", "Jordan Leroy");
  assert.equal(preuve?.fichier.id, "f-jordan");
  assert.equal(preuve?.page.page, 1);
  const mauvais = preuveBulletin(lot, "emprunteur", "2026-01", "Camille Martin");
  assert.equal(mauvais?.fichier.id, "f-camille");
});

test("lireBail extrait loyer unique", () => {
  const texte = `
BAIL D HABITATION — SPECIMEN FICTIF
Locataire : Jordan Leroy
Loyer mensuel hors charges : 850,00
Charges locatives : 80,00
Duree du bail : 3 ans
`;
  const page = lireBail(texte, 1, "PDF");
  assert.equal(page.titulaire, "Jordan Leroy");
  assert.equal(page.loyerMensuel, 85000);
  assert.equal(page.chargesLocatives, 8000);
});

test("lireBail ambigu → pas d'invention", () => {
  const texte = "BAIL FICTIF\nLoyer 850,00\nLoyer 900,00";
  const page = lireBail(texte, 1, "OCR");
  assert.equal(page.loyerMensuel, null);
  assert.ok(page.champsManquants?.includes("loyerMensuel"));
});

test("lireIdentite MRZ fictive", () => {
  const texte = `
CARTE NATIONALE D IDENTITE
NOM: MARTIN
PRENOMS: CAMILLE
IDFRAX00X00<<0<<<<<<<<<<<<<<<
<<<<<<<MARTIN<<CAMILLE<<<<<<<
`;
  const page = lireIdentite(texte, 1, "OCR");
  assert.match(page.titulaire ?? "", /CAMILLE|MARTIN/i);
});

test("compromis prose + prix", () => {
  const texte = `
COMPROMIS DE VENTE FICTIF
Le bien immobilier appartement T2
situe a 5 avenue des Specimens Fictifs 75000 PARIS
Parcelle : section AB n 42
Vendeur : Patrice Durand
Acheteur : Camille Martin
Me Sophie Bernard notaire
Le prix de vente est fixe a 285 000,00 euros
Annexes : diagnostics
`;
  const champs = lireCompromis(texte, 1);
  assert.ok(champs.find((c) => c.champ === "adresse")?.valeur);
  assert.equal(champs.find((c) => c.champ === "prix")?.valeur?.replace(/\s/g, "").includes("285"), true);
  assert.ok(champs.find((c) => c.champ === "acheteurs")?.valeur);
});

test("CAF / livret / cadastre fixtures", () => {
  assert.equal(lireCaf("Attestation CAF\nAllocataire : Alex Moreau", 1, "PDF").titulaire, "Alex Moreau");
  assert.ok(lireLivret("Livret de famille\nEpoux : Jordan Leroy", 1, "PDF").titulaire);
  assert.ok(lireCadastreOuPlan("Extrait\nParcelle : AB 12", 1, "PDF").titulaire);
  assert.match(lireCadastreOuPlan("Plan\nSECTION AB N 42", 1, "OCR").titulaire ?? "", /SECTION AB/);
});

test("avis fiscal : revenu imposable voisin", () => {
  const texte = `
AVIS D IMPOT SUR LES REVENUS 2023 SPECIMEN
REVENU FISCAL DE REFERENCE : 41 250,00
REVENU IMPOSABLE
38 900,00
REVENU NET IMPOSABLE
38 900,00
`;
  const page = lireChamps(texte, 2, "OCR", { typePiece: "fiscal" });
  assert.equal(page.revenuFiscalReference, 4125000);
  assert.equal(page.netImposable, 3890000);
  assert.equal(page.anneeFiscale, 2023);
});

test("bail MONTANT DU LOYER MENSUEL + manuscrit illisible", () => {
  const lisible = `
BAIL FICTIF
Locataire : Camille Martin
Le montant du loyer mensuel est fixe a 920,00 euros
Charges locatives : 75,00
`;
  assert.equal(lireBail(lisible, 2, "PDF").loyerMensuel, 92000);
  const manuscrit = `
BAIL FICTIF
A. LOYER :
Le montant du loyer mensuel est fixe a …… €
`;
  const page = lireBail(manuscrit, 2, "OCR");
  assert.equal(page.loyerMensuel, null);
  assert.ok(page.champsManquants?.includes("loyerIllisible"));
});

test("detecterTypeDocument + fusion OCR", () => {
  assert.equal(detecterTypeDocument("CARTE NATIONALE D IDENTITE REPUBLIQUE FRANCAISE"), "identite");
  assert.equal(detecterTypeDocument("Attestation CAF Allocataire"), "caf");
  const fusion = fusionnerTextesOcr(["NOM : DUPONT", "NOM : DUPONT", "PRENOMS : Alice"]);
  assert.match(fusion, /DUPONT/);
  assert.match(fusion, /Alice/);
});

test("identite MRZ + labels", () => {
  const page = lireIdentite(`
REPUBLIQUE FRANCAISE
CARTE NATIONALE D IDENTITE
NOM: MARTIN
PRENOMS: CAMILLE
IDFRAX00X00<<0<<<<<<<<<<<<<<<
<<<<<<<MARTIN<<CAMILLE<<<<<<<
`, 1, "OCR");
  assert.match(page.titulaire ?? "", /CAMILLE|MARTIN/i);
});
