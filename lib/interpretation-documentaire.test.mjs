import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  OLLAMA_CHAT_OPTIONS,
  OLLAMA_KEEP_ALIVE,
  TIMEOUT_INTERPRETATION_MS,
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
