import {test} from "node:test";
import assert from "node:assert/strict";
import {classerQuestion} from "./questions-dossier.ts";
for (const [q,r] of [
  ["Quel salaire a été corrigé ?", "revenus"],
  ["Quels crédits apparaissent ?", "credits"],
  ["Quels bulletins manquent ?", "pieces"],
  ["Écarts de salaire ?", "controles"],
  ["Virement de salaire", "comptes"],
  ["Faut-il accepter le crédit ?", "decision"],
  ["À quelle heure ?", "aide"],
]) test(q,()=>assert.equal(classerQuestion(q),r));
