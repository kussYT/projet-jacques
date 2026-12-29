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
