import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  exporterRegistreJson,
  exporterRegistreCsv,
  listerClausesManquantes,
  confirmerOllamaLocalSansIaExterne,
} from "./registre-traitements.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const registre = JSON.parse(
  readFileSync(join(root, "fixtures/cifacil-conformite/registre-draft.json"), "utf8"),
);
const prestataires = JSON.parse(
  readFileSync(join(root, "fixtures/cifacil-conformite/prestataires.json"), "utf8"),
);

test("JACQ-58 : registre draft exportable JSON + CSV", () => {
  assert.equal(registre.statut, "draft_non_valide");
  assert.equal(registre.traitements.length, 8);
  const json = exporterRegistreJson(registre);
  assert.match(json, /Draft non validé|draft_non_valide/);
  const csv = exporterRegistreCsv(registre);
  assert.match(csv, /^id,finalite/);
  assert.match(csv, /T8/);
});

test("JACQ-59 : prestataires + Ollama local sans IA externe + clauses manquantes", () => {
  assert.equal(confirmerOllamaLocalSansIaExterne(prestataires), true);
  assert.equal(prestataires.choixIa.iaExterne, false);
  const manquantes = listerClausesManquantes(prestataires);
  assert.ok(manquantes.length >= 3);
  assert.ok(manquantes.some((m) => m.id === "P1"));
  assert.ok(prestataires.prestataires.some((p) => p.nom.includes("Ollama")));
});
