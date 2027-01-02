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

import {regrouper} from "./estimation.ts";
const encours = [{capital:1200000,mensualite:55000,mois:24},{capital:600000,mensualite:35000,mois:18}];
test("Regroupement : les anciens prêts s’arrêtent chacun à leur échéance",()=>{
  const r=regrouper(encours,5,5,0.3,70000);
  assert.equal(r.reste,1950000);
  assert.equal(r.actuel,90000);
  assert.equal(r.pret.initial,1870000);
  assert.equal(r.duree,24);
  assert.ok(r.delta<0 && r.variation>0);
  assert.equal(r.total,r.pret.lignes.reduce((s,l)=>s+l.paiement,0));
});
test("Regroupement à taux nul, frais inclus une fois et refus des incohérences",()=>{
  const r=regrouper(encours,2,0,0,12000);
  assert.equal(r.variation,-138000);
  assert.equal(r.pret.mensualite,75500);
  assert.throws(()=>regrouper([encours[0]],2,0,0,0));
  assert.throws(()=>regrouper([...encours,{capital:100000,mensualite:100,mois:4}],2,0,0,0));
});
