import test from "node:test";
import assert from "node:assert/strict";
import { estDeclaration2042 } from "./declaration.ts";
test("2042 : isoler le formulaire sans écarter un avis qui le mentionne", () => {
  const titre = "2042\n24\nDÉCLARATION DES REVENUS 2024";
  assert.equal(estDeclaration2042(titre), true);
  assert.equal(estDeclaration2042(titre + " texte".repeat(90) + " avis d’impôt"), true);
  assert.equal(estDeclaration2042("2042 N°10330 * 29 " + " ".repeat(1000) + "État civil"), true);
  assert.equal(estDeclaration2042("Avis d’impôt 2025 " + titre), false);
  assert.equal(estDeclaration2042("Net imposable 2042 euros"), false);
});
