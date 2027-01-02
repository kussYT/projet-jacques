import test from "node:test";
import assert from "node:assert/strict";
import { lireChamps } from "./lecture-dossier.ts";
import { operationsReleve, lireEcheancesReleve, lireCommissionsIntervention } from "./lecture-credits.ts";
import { proposerRattachement } from "./prets.ts";

const paie = texte => lireChamps(texte, 2, "PDF", {typePiece:"bulletin"});
test("Paie : un cumul ne devient jamais un salaire mensuel", () => {
  const page = paie("Net imposable annuel 29 871,22");
  assert.equal(page.netImposable, null);
  assert.equal(page.cumulAnnuel, 2987122);
  assert.equal(paie("Cumul net imposable 29 871,22").netImposable, null);
});
test("Paie : séparer le mois, le cumul et les valeurs contradictoires", () => {
  assert.equal(paie("Net fiscal mensuel 2 300,11\nCumul net imposable 27 601,32").netImposable, 230011);
  assert.equal(paie("Net fiscal 2 300,11\nNet imposable 2 100,00").netImposable, null);
});
test("Banque : montant séparé, date à points et page conservée", () => {
  const txt = "05.02.2026 ECH. PRET AB-18\n- 854,20 EUR";
  const [op] = operationsReleve(txt, 3);
  assert.equal(op.date,"2026-02-05");
  assert.equal(op.centimes,85420);
  assert.equal(lireEcheancesReleve(txt,3)[0].page,3);
});
test("Banque : ni solde voisin ni débit de salaire pris pour un revenu", () => {
  assert.equal(lireEcheancesReleve("ECH PRET 850,00 1 200,00",1)[0].montantCentimes,null);
  assert.equal(lireCommissionsIntervention("COMMISSION INTERVENTION 8,00 50,00",1)[0].montantCentimes,null);
  assert.notEqual(operationsReleve("01/04/2026 VIR SALAIRE -2 050,00",1)[0].nature,"Salaire possible");
});
test("Crédits : référence incomplète ou montant contradictoire", () => {
  const prets = [{id:"1",code:"AB-1",mensualiteCentimes:85000},{id:"2",code:"AB-2",mensualiteCentimes:85000}];
  const choix = (libelle,montantCentimes) => proposerRattachement({libelle,montantCentimes},prets).pretId;
  assert.equal(choix("ECH PRET AB-12",85000),null);
  assert.equal(choix("ECH PRET AB-1",45000),null);
  assert.equal(choix("ECH PRET AB-1",85000),"1");
});

import { controlesDossier } from "./lecture-dossier.ts";
test("Le net après impôt reste distinct du net avant impôt",()=>{
  const p = paie("NET A PAYER AVANT IMPOT 2 300,00\nNET A PAYER APRES IMPOT 2 100,00");
  assert.equal(p.netVerse,210000);
  assert.equal(p.netAvantImpot,230000);
});
test("Deux bulletins contradictoires signalés chacun avec sa preuve, sans mélange des rôles",()=>{
  const fichiers = [200000,210000].map((netImposable,i)=>({
    type:"bulletin",id:String(i),nom:"bulletin",personneRole:"emprunteur",
    pages:[{titulaire:"Camille Martin",mois:"2026-01",netImposable,page:i+1}]
  }));
  const lot = {nom:"Camille Martin",nomCoemprunteur:"Camille Martin",fichiers};
  const alertes = ()=>controlesDossier(lot).filter(a=>a.motif.includes("Nets imposables différents"));
  assert.deepEqual(alertes().map(a=>a.page),[1,2]);
  fichiers[1].personneRole="coemprunteur";
  assert.equal(alertes().length,0);
});
