import test from "node:test";
import assert from "node:assert/strict";
import {documenter, doubleLecturePage,reconcilierPage,lirePageIaStructuree} from "./double-lecture.ts";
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

test("un montant identique sans preuve ne crée pas d’accord",()=>{
 const page=reconcilierPage({mois:"2025-12",netImposable:242000},{etat:"lu",champs:{netImposable:242000}});
 assert.equal(page.doubleLecture.champs.find(c=>c.champ==="netImposable").statut,"desaccord");
});
test("même RFR, exercice différent",()=>{
 const ia=documenter("Année fiscale : 2024\nRevenu fiscal de référence : 28 860,00","fiscal",{anneeFiscale:2024,revenuFiscalReference:2886000});
 assert.equal(ia.preuves.revenuFiscalReference.periode,"2024");
 const page=reconcilierPage({anneeFiscale:2025,revenuFiscalReference:2886000},ia);
 assert.equal(page.doubleLecture.champs.find(c=>c.champ==="revenuFiscalReference").statut,"desaccord");
});
test("sorties structurées simulées, JPEG sans net et schémas invalides",async()=>{
 const complet={titulaire:null,mois:"2025-12",netVerse:null,netAvantImpot:null,netImposable:242000,cumulAnnuel:null};
 for(const [reponse,attendu] of [[complet,"lu"],[{...complet,autre:123},"schema_invalide"],[{...complet,netImposable:"2420"},"schema_invalide"],[{mois:"2025-12"},"schema_invalide"]]){
  const lecture=await lirePageIaStructuree({type:"bulletin",texte:"Mois : 2025-12\nNet payé : 2 420,00",config:{active:true,url:"http://localhost:11434",modele:"mock",timeoutMs:500},
   fetchImpl:async()=>Response.json({message:{content:JSON.stringify(reponse)}})});
  assert.equal(lecture.etat,attendu);
  assert.equal(lecture.champs.netImposable??null,null);
  if(attendu==="lu")assert.deepEqual(lecture.reserves,["netImposable"]);
 }
});

test("la citation mensuelle conserve sa période et exclut le cumul contradictoire",async t=>{
 const extraits=[
   {champ:"net_imposable",valeur:"2 420,00",citation:"Net imposable : 2 420,00"},
   {champ:"cumul_annuel",valeur:"2 420,00",citation:"Net imposable : 2 420,00"}
 ];
 t.mock.method(globalThis,"fetch",async()=>Response.json({message:{content:JSON.stringify({extraits})}}));
 const lecture=await interpreterPage(texte,"mock",AbortSignal.timeout(3000));
 assert.equal(lecture.etatModele,"a_verifier");
 assert.deepEqual(lecture.extraits,[{...extraits[0],periodeSource:"2025-12"}]);
});
