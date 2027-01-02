import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { lireChamps, preuveBulletin } from "./lecture-dossier.ts";
import { motifQualiteImage } from "./qualite-image.ts";

const dossier = new URL("../fixtures/bulletins-lot2a/", import.meta.url);
for (const cas of JSON.parse(await readFile(new URL("verite.json", dossier), "utf8"))) {
  test("A · lecture du PDF fictif " + cas.id, async () => {
    const data = new Uint8Array(await readFile(new URL(cas.fichier, dossier)));
    const task = getDocument({data, useSystemFonts: true});
    const doc = await task.promise;
    try {
      const page = await doc.getPage(1);
      const texte = (await page.getTextContent()).items.map(item => item.str).filter(Boolean).join("\n");
      const lu = lireChamps(texte, 1, "texte", {typePiece:"bulletin"});
      assert.equal(lu.netAvantImpot, cas.verite_centimes);
      if (cas.id === "13e-mois") assert.equal(lu.motifRevueRevenu, true);
      assert.equal(lu.titulaire, cas.titulaire);
      const lot = { fichiers: [{type:"bulletin", personneRole:"emprunteur", pages:[lu]}] };
      assert.equal(preuveBulletin(lot, "emprunteur", lu.mois, "Autre Titulaire"), null);
      assert.equal(preuveBulletin(lot, "coemprunteur", lu.mois, cas.titulaire), null);
      assert.equal(preuveBulletin(lot, "emprunteur", lu.mois, cas.titulaire)?.page.page, 1);
    } finally {
      await task.destroy();
    }
  });
}


test("B · image floue signalée", async () => {
  assert.ok(await motifQualiteImage(await readFile(new URL("../demo-documentaire/flou.jpg", dossier))));
});

test("B · rapprochement à personne et période constantes, RFR commun exclu", async () => {
  const {controlesDossier} = await import("./lecture-dossier.ts");
  const page = {page:1, titulaire:"Camille Martin", mois:"2026-01", netVerse:220000, netImposable:230000};
  const lot = {nom:page.titulaire, fichiers:[
    {type:"bulletin",personneRole:"emprunteur",pages:[page]},
    {type:"releve",personneRole:"emprunteur",pages:[{...page,operations:[
      {nature:"Salaire possible",date:"2026-01-30",centimes:215000}
    ]}]},
    {type:"fiscal",personneRole:"commun",pages:[{page:2,revenuFiscalReference:7200000}]}
  ]};
  assert.match(controlesDossier(lot)[0].motif, /virement/);
  lot.fichiers[1].personneRole = "commun";
  assert.deepEqual(controlesDossier(lot), []);
  lot.nom = "Autre Personne";
  assert.match(controlesDossier(lot)[0].motif, /Titulaire différent/);
});

test("Une proposition IA isolée et un désaccord restent à vérifier", async () => {
  const {controlesDossier} = await import("./lecture-dossier.ts");
  const p = {page:2, doubleLecture:{iaEtat:"lu", champs:[
    {champ:"netVerse", statut:"desaccord"}, {champ:"titulaire", statut:"ia_seule"}]}};
  const lot = {nom:"Alex Martin", fichiers:[{type:"releve", id:"test", pages:[p]}]};
  assert.match(controlesDossier(lot)[0].motif, /netVerse, titulaire/);
  p.doubleLecture = {iaEtat:"indisponible", champs:[]};
  assert.match(controlesDossier(lot)[0].motif, /indisponible/);
});
