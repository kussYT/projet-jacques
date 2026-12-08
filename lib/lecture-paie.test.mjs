import test from "node:test";
import assert from "node:assert/strict";
import { lireChamps, preuveBulletin } from "./lecture-dossier.ts";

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

const avisCommun = `
AVIS D'IMPOT SUR LES REVENUS — SPECIMEN FICTIF
Titulaire : Camille Martin et Jordan Leroy
Annee des revenus : 2024

Revenus globaux : 52 400,00
Revenu fiscal de reference : 48 120,00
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
