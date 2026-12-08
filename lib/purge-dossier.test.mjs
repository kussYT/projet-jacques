import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  creerMagasinVide,
  chargerFixtureDansMagasin,
  purgerDossier,
  restaurerDepuisSauvegarde,
} from "./purge-dossier.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fixture = JSON.parse(
  readFileSync(join(root, "fixtures/cifacil-conformite/dossier-transfert-fictif.json"), "utf8"),
);

test("JACQ-60 : purge complète originaux, extractions, caches, exports, sauvegardes", () => {
  const magasin = creerMagasinVide();
  chargerFixtureDansMagasin(magasin, {
    dossierId: fixture.dossierId,
    pieces: fixture.pieces,
    extractions: fixture.extractions,
    caches: fixture.caches,
    exports: [{ exportId: "exp-1", contenu: "jacques-transfert-v1" }],
  });
  magasin.sauvegardes["bak-1"] = {
    dossierId: fixture.dossierId,
    snapshot: { secret: "ne-doit-pas-reapparaitre" },
  };

  const rapport = purgerDossier(magasin, fixture.dossierId, "responsable-nord", "2026-12-08T13:00:00.000Z");
  assert.equal(rapport.ok, true);
  assert.equal(rapport.supprime.pieces, 3);
  assert.equal(rapport.supprime.extractions, 1);
  assert.equal(rapport.supprime.caches, 1);
  assert.equal(rapport.supprime.exports, 1);
  assert.equal(rapport.supprime.sauvegardes, 1);
  assert.equal(rapport.restes.length, 0);
  assert.equal(magasin.dossiers[fixture.dossierId], undefined);
  assert.equal(Object.keys(magasin.pieces).length, 0);

  const resto = restaurerDepuisSauvegarde(magasin, "bak-1");
  assert.equal(resto.ok, false);
  assert.match(resto.motif, /Sauvegarde absente|purge/i);
  assert.equal(magasin.dossiers[fixture.dossierId], undefined);
  assert.equal(magasin.journal.at(-1)?.evenement, "purge_dossier");
});

test("JACQ-60 : purge d’un dossier inexistant → ok false", () => {
  const magasin = creerMagasinVide();
  const rapport = purgerDossier(magasin, "inconnu", "acteur");
  assert.equal(rapport.ok, false);
  assert.equal(rapport.supprime.dossier, false);
});
