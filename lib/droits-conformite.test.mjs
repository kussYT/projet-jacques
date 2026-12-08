import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { autoriser, motifRefus } from "./droits.ts";
import { construireExportTransfert, journalExportEvenement } from "./export-transfert.ts";
import { creerMagasinVide, chargerFixtureDansMagasin, purgerDossier } from "./purge-dossier.ts";
import { exporterRegistreJson } from "./registre-traitements.ts";
import { creerPartage, transmettre } from "./partage-bancaire.ts";

/**
 * Miroir de lib/droits-conformite.ts — évite la chaîne d’imports Next sous strip-types.
 */
function exigerExportTransfert(ctx, dossier, acteur, exporteLe) {
  if (!autoriser(ctx, "exporter_transfert")) {
    return { ok: false, motif: motifRefus(ctx, "exporter_transfert") };
  }
  return {
    ok: true,
    valeur: {
      export: construireExportTransfert(dossier, exporteLe),
      evenement: journalExportEvenement(acteur, dossier.dossierId, exporteLe),
    },
  };
}

function exigerPurgeDossier(ctx, magasin, dossierId, acteur, at) {
  if (!autoriser(ctx, "purger_dossier")) {
    return { ok: false, motif: motifRefus(ctx, "purger_dossier") };
  }
  return { ok: true, valeur: purgerDossier(magasin, dossierId, acteur, at) };
}

function exigerExportRegistre(ctx, registre) {
  if (!autoriser(ctx, "exporter_registre")) {
    return { ok: false, motif: motifRefus(ctx, "exporter_registre") };
  }
  return { ok: true, valeur: exporterRegistreJson(registre) };
}

function exigerCreerPartage(ctx, params) {
  if (!autoriser(ctx, "partage_bancaire")) {
    return { ok: false, motif: motifRefus(ctx, "partage_bancaire") };
  }
  try {
    return { ok: true, valeur: creerPartage(params) };
  } catch (e) {
    return { ok: false, motif: e.message };
  }
}

function exigerTransmettrePartage(ctx, partage, at) {
  if (!autoriser(ctx, "partage_bancaire") || !autoriser(ctx, "envoi")) {
    return { ok: false, motif: motifRefus(ctx, "partage_bancaire") || motifRefus(ctx, "envoi") };
  }
  return { ok: true, valeur: transmettre(partage, at) };
}

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fixture = JSON.parse(
  readFileSync(join(root, "fixtures/cifacil-conformite/dossier-transfert-fictif.json"), "utf8"),
);
const registre = JSON.parse(
  readFileSync(join(root, "fixtures/cifacil-conformite/registre-draft.json"), "utf8"),
);

const courtierNord = {
  role: "courtier",
  cabinetId: "cabinet-fictif-nord",
  agenceId: null,
  revoque: false,
  dossierCabinetId: "cabinet-fictif-nord",
  dossierAgenceId: "orpi-a-fictif",
};

const agenceOrpi = {
  role: "agence",
  cabinetId: "cabinet-fictif-nord",
  agenceId: "orpi-a-fictif",
  revoque: false,
  dossierCabinetId: "cabinet-fictif-nord",
  dossierAgenceId: "orpi-a-fictif",
};

const responsableNord = {
  ...courtierNord,
  role: "responsable",
};

test("JACQ-53 / droits : courtier peut exporter transfert ; agence refusée", () => {
  assert.equal(autoriser(courtierNord, "exporter_transfert"), true);
  assert.equal(autoriser(agenceOrpi, "exporter_transfert"), false);
  const ok = exigerExportTransfert(courtierNord, fixture, "courtier-nord", "2026-12-08T14:00:00.000Z");
  assert.equal(ok.ok, true);
  assert.equal(ok.valeur.export.cifacil.integrationApi, false);
  assert.equal(ok.valeur.evenement.evenement, "export_transfert");
  const ko = exigerExportTransfert(agenceOrpi, fixture, "agence-orpi-a");
  assert.equal(ko.ok, false);
});

test("JACQ-60 / droits : seul responsable peut purger ; inter-cabinets refusé", () => {
  assert.equal(autoriser(courtierNord, "purger_dossier"), false);
  assert.equal(autoriser(responsableNord, "purger_dossier"), true);
  const magasin = creerMagasinVide();
  chargerFixtureDansMagasin(magasin, {
    dossierId: fixture.dossierId,
    pieces: fixture.pieces,
    extractions: fixture.extractions,
    caches: fixture.caches,
  });
  const refuseCourtier = exigerPurgeDossier(courtierNord, magasin, fixture.dossierId, "courtier-nord");
  assert.equal(refuseCourtier.ok, false);
  assert.equal(Object.keys(magasin.dossiers).length, 1);

  const autreCab = { ...responsableNord, dossierCabinetId: "cabinet-fictif-sud" };
  assert.equal(autoriser(autreCab, "purger_dossier"), false);

  const ok = exigerPurgeDossier(responsableNord, magasin, fixture.dossierId, "resp-nord");
  assert.equal(ok.ok, true);
  assert.equal(ok.valeur.ok, true);
});

test("JACQ-58 / droits : export registre réservé responsable", () => {
  assert.equal(autoriser(courtierNord, "exporter_registre"), false);
  assert.equal(autoriser(responsableNord, "exporter_registre"), true);
  assert.equal(exigerExportRegistre(courtierNord, registre).ok, false);
  const ok = exigerExportRegistre(responsableNord, registre);
  assert.equal(ok.ok, true);
  assert.match(ok.valeur, /jacques-registre-v1|draft_non_valide/);
});

test("JACQ-54 / droits : partage bancaire courtier OK ; agence refusée", () => {
  const params = {
    partageId: "share-droit-1",
    dossierId: fixture.dossierId,
    destinataire: "banque-fictive@example.test",
    fichiers: [fixture.pieces[0].pieceId],
    expireLe: "2026-12-31T23:59:59.000Z",
    permissionEnvoi: true,
  };
  const ok = exigerCreerPartage(courtierNord, params);
  assert.equal(ok.ok, true);
  assert.equal(exigerCreerPartage(agenceOrpi, params).ok, false);
  const tx = exigerTransmettrePartage(courtierNord, ok.valeur, "2026-12-08T15:00:00.000Z");
  assert.equal(tx.ok, true);
  assert.equal(tx.valeur.etat, "transmission");
});
