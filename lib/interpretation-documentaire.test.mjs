import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  OLLAMA_CHAT_OPTIONS,
  OLLAMA_KEEP_ALIVE,
  TIMEOUT_INTERPRETATION_MS,
  dedupeExtraits,
  signalInterpretation,
} from "./interpretation-documentaire.ts";

describe("paramètres Interpréter (démo VPS / Ollama cold)", () => {
  it("autorise un cold start ~60 s (timeout app ≥ 90 s)", () => {
    assert.ok(TIMEOUT_INTERPRETATION_MS >= 90_000);
  });

  it("force num_ctx 2048 et keep_alive non vide", () => {
    assert.equal(OLLAMA_CHAT_OPTIONS.num_ctx, 2048);
    assert.equal(OLLAMA_CHAT_OPTIONS.temperature, 0);
    assert.match(OLLAMA_KEEP_ALIVE, /^\d+[smh]$/);
  });

  it("signalInterpretation produit un AbortSignal", () => {
    const signal = signalInterpretation(1);
    assert.equal(signal.aborted, false);
    assert.ok(typeof signal.addEventListener === "function");
  });
});

describe("dedupeExtraits", () => {
  it("conserve un seul employeur quand le modèle répète le même extrait", () => {
    const doublons = Array.from({ length: 12 }, () => ({
      champ: "employeur",
      valeur: "ACME Demo SAS",
      citation: "Employeur: ACME Demo SAS",
    }));
    const uniques = dedupeExtraits(doublons);
    assert.equal(uniques.length, 1);
    assert.equal(uniques[0].valeur, "ACME Demo SAS");
  });

  it("garde des valeurs distinctes pour un même champ", () => {
    const uniques = dedupeExtraits([
      { champ: "prime", valeur: "13e mois", citation: "Prime: 13e mois" },
      { champ: "prime", valeur: "Variable", citation: "Prime: Variable" },
      { champ: "prime", valeur: "13e mois", citation: "Prime: 13e mois (bis)" },
    ]);
    assert.equal(uniques.length, 2);
    assert.deepEqual(uniques.map((e) => e.valeur), ["13e mois", "Variable"]);
  });

  it("est insensible à la casse de la valeur", () => {
    const uniques = dedupeExtraits([
      { champ: "employeur", valeur: "ACME Demo SAS", citation: "a" },
      { champ: "employeur", valeur: "acme demo sas", citation: "b" },
    ]);
    assert.equal(uniques.length, 1);
  });
});
