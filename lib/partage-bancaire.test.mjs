import test from "node:test";
import assert from "node:assert/strict";
import {
  creerPartage,
  transmettre,
  enregistrerConsultation,
  marquerVersement,
  revoquer,
} from "./partage-bancaire.ts";

test("JACQ-54 : cycle manuel → transmission → réception → versement", () => {
  let p = creerPartage({
    partageId: "share-1",
    dossierId: "f6a11111-1111-4111-8111-1111111111a1",
    destinataire: "banque-fictive@example.test",
    fichiers: ["f6b11111-1111-4111-8111-1111111111b1"],
    expireLe: "2026-12-31T23:59:59.000Z",
    permissionEnvoi: true,
    at: "2026-12-08T10:00:00.000Z",
  });
  assert.equal(p.etat, "manuel");
  p = transmettre(p, "2026-12-08T10:01:00.000Z");
  assert.equal(p.etat, "transmission");
  p = enregistrerConsultation(p, "banque-fictive", "2026-12-08T11:00:00.000Z");
  assert.equal(p.etat, "reception");
  assert.equal(p.consultations.length, 1);
  p = marquerVersement(p, "2026-12-08T12:00:00.000Z");
  assert.equal(p.etat, "versement");
});

test("JACQ-54 : révocation et expiration bloquent la consultation", () => {
  let p = creerPartage({
    partageId: "share-2",
    dossierId: "d",
    destinataire: "x@example.test",
    fichiers: ["a"],
    expireLe: "2026-12-01T00:00:00.000Z",
    permissionEnvoi: true,
  });
  p = transmettre(p, "2026-11-30T12:00:00.000Z");
  p = enregistrerConsultation(p, "banque", "2026-12-08T12:00:00.000Z");
  assert.equal(p.etat, "expire");

  let q = creerPartage({
    partageId: "share-3",
    dossierId: "d",
    destinataire: "y@example.test",
    fichiers: ["a"],
    expireLe: "2026-12-31T00:00:00.000Z",
    permissionEnvoi: true,
  });
  q = revoquer(q);
  assert.equal(q.etat, "revoque");
  assert.throws(() => enregistrerConsultation(q, "banque"), /révoqué/i);
});

test("JACQ-54 : pas d’envoi sans permission", () => {
  const p = creerPartage({
    partageId: "share-4",
    dossierId: "d",
    destinataire: "z@example.test",
    fichiers: ["a"],
    expireLe: "2026-12-31T00:00:00.000Z",
    permissionEnvoi: false,
  });
  assert.throws(() => transmettre(p), /Permission/i);
});
