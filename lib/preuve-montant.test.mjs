import test from "node:test";
import assert from "node:assert/strict";
import {documenter, doubleLecturePage} from "./double-lecture.ts";
import {interpreterPage} from "./interpretation-documentaire.ts";
import {prioriteDialogue} from "./questions-dossier.ts";

const texte="Période de paie : 01/12/2025\nNet imposable : 2 420,00\nCumul annuel net imposable : 28 930,00";
test("Beta et relances sans classification par modèle",()=>{
 for(const question of ["Beta","Quelle source ?","D'où vient cette mensualité ?","D’où vient cette mensualité ?"])assert.equal(prioriteDialogue(question,["P-BETA-8842"],true),true);
});
test("conflit modèle, le script reste intact et la divergence visible",async()=>{
 const pageScript={page:1,mois:"2025-12",netImposable:242000};
 const page=await doubleLecturePage({pageScript,texte,type:"bulletin",iaMock:{etat:"lu",champs:{mois:"2025-12",netImposable:2893000}}});
 assert.equal(page.netImposable,242000);
 assert.deepEqual(pageScript,{page:1,mois:"2025-12",netImposable:242000});
 assert.equal(page.doubleLecture.champs.find(c=>c.champ==="netImposable").statut,"desaccord");
});
test("citation exacte du mauvais champ refusée",async t=>{
 const citation="Cumul annuel net imposable : 28 930,00";
 t.mock.method(globalThis,"fetch",async()=>Response.json({message:{content:JSON.stringify({extraits:[{champ:"net_imposable",valeur:"28 930,00",citation}]})}}));
 assert.equal((await interpreterPage(texte,"mock",AbortSignal.timeout(3000))).etat,"a_verifier");
});
test("la preuve conserve le libellé, le montant et la période",()=>{
 const lecture=documenter(texte,"bulletin",{mois:"2025-12",netImposable:242000,cumulAnnuel:2893000});
 assert.equal(lecture.champs.netImposable,242000);
 assert.equal(lecture.champs.cumulAnnuel,2893000);
 assert.equal(lecture.preuves.netImposable.citation,"Net imposable : 2 420,00");
});
