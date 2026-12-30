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

import { echeancier } from "./estimation.ts";
test("Chaque échéance équilibre les centimes et solde le capital",()=>{
  for (const [capital,ans,taux,assurance] of [[240000,20,3.5,0.3],[100000,15,0,0],[185321.67,25,4.19,0.22]]) {
    const o=echeancier(capital,ans,taux,assurance);
    assert.equal(o.lignes.length,ans*12);
    assert.equal(o.lignes.at(-1).solde,0);
    assert.equal(o.lignes.reduce((s,l)=>s+l.amorti,0),Math.round(capital*100));
    assert.equal(o.lignes.reduce((s,l)=>s+l.paiement,0),o.initial+o.cout);
    for(const l of o.lignes) assert.equal(l.paiement,l.amorti+l.interet+l.prime);
  }
  const premier=echeancier(240000,20,3.5,0.3).lignes[0];
  assert.equal(premier.interet,70000);
  assert.equal(premier.prime,6000);
  assert.equal(premier.paiement,145190);
  assert.throws(()=>echeancier(100000,0,3,0));
});
