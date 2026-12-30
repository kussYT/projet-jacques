import {test} from "node:test";
import assert from "node:assert/strict";
import { estimation } from "./estimation.ts";

test("Taux nul, assurance modifiable et capital limité par les charges",()=>{
  const libre = estimation(250000,10000,20,0,4000,200,0);
  assert.equal(libre.mensualite,1000);
  assert.equal(libre.capacite,288000);
  assert.equal(libre.endettement,30);
  assert.equal(libre.reste,2800);
  assert.equal(estimation(240000,0,20,0,4000,200).mensualite,1060);
  assert.equal(estimation(240000,0,20,3.5,4000,1500).capacite,0);
});

test("Comparaison à taux fixe hors assurance et apport supérieur au prix",()=>{
  const r = estimation(240000,0,20,3.5,4000,200,0);
  assert.equal(r.mensualite.toFixed(2),"1391.90");
  assert.equal(estimation(200000,240000,20,3.5,4000,200).mensualite,0);
});
