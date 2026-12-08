import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  SCHEMA_TRANSFERT,
  construireExportTransfert,
  exportTransfertJson,
  inventairePiecesCsv,
  journalExportEvenement,
} from "./export-transfert.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fixture = JSON.parse(
  readFileSync(join(root, "fixtures/cifacil-conformite/dossier-transfert-fictif.json"), "utf8"),
);

test("JACQ-53 : export transfert v1 sans API Cifacil", () => {
  const exp = construireExportTransfert(fixture, "2026-12-08T12:00:00.000Z");
  assert.equal(exp.schema, SCHEMA_TRANSFERT);
  assert.equal(exp.cifacil.integrationApi, false);
  assert.equal(exp.cifacil.reprise, "manuelle");
  assert.equal(exp.champsVerifies.length, 4);
  assert.equal(exp.pieces.length, 3);
  assert.equal(exp.mesureRessaisie.champsEncoreManuelsEstimes, 6);
  assert.match(exp.avertissement, /aucune intégration API Cifacil/i);
  assert.ok(!JSON.stringify(exp).includes("api.cifacil"));
});

test("JACQ-51 / 53 : JSON sérialisable + inventaire CSV sécurisé", () => {
  const json = exportTransfertJson(fixture, "2026-12-08T12:00:00.000Z");
  const parsed = JSON.parse(json);
  assert.equal(parsed.dossier.reference, "DEMO-PHASE6-A");
  const csv = inventairePiecesCsv([
    ...fixture.pieces,
    {
      pieceId: "x",
      categorie: "autre",
      libelle: "=1+1",
      personneRole: "emprunteur",
      mois: null,
      nomFichier: "x.pdf",
      pages: 1,
      etat: "recue",
    },
  ]);
  assert.match(csv, /'=1\+1/);
  const evt = journalExportEvenement("courtier-nord", fixture.dossierId, "2026-12-08T12:00:00.000Z");
  assert.equal(evt.evenement, "export_transfert");
});
