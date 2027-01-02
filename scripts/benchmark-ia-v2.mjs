// Node 22. Mode par défaut hors réseau, corpus fermé de démonstration.
import {readFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {dirname,join} from "node:path";
import {createCanvas} from "@napi-rs/canvas";
import {getDocument} from "pdfjs-dist/legacy/build/pdf.mjs";
import {createWorker} from "tesseract.js";
import {documenter,lirePageIaStructuree} from "../lib/double-lecture.ts";
import {lireEcheancesReleve,lireCommissionsIntervention} from "../lib/lecture-credits.ts";
import {prioriteDialogue} from "../lib/questions-dossier.ts";
import {preuveMontant} from "../lib/preuve-montant.mjs";

const corpus=JSON.parse(await readFile(new URL("../fixtures/ia-v2/verite.json",import.meta.url),"utf8"));
const modele=process.argv[2];
if(modele&&!/^[\w.-]+(:[\w.-]+)?$/.test(modele)||/cloud/i.test(modele||""))throw Error("Modèle local uniquement");
const config={active:true,url:"http://127.0.0.1:11434",modele,timeoutMs:90000,concurrence:1};
let worker;
async function ocr(data){
  const langPath=join(dirname(createRequire(import.meta.url).resolve("@tesseract.js-data/fra/package.json")),"4.0.0_best_int");
  worker??=await createWorker("fra",1,{langPath,cacheMethod:"none"});
  return (await worker.recognize(data)).data.text;
}
async function lire(c){
  if(!c.fichier)return c.texte;
  const data=await readFile(new URL("../fixtures/"+c.fichier,import.meta.url));
  if(c.fichier.endsWith(".jpg"))return ocr(data);
  const task=getDocument({data:new Uint8Array(data),useSystemFonts:true});
  try{
    const page=await (await task.promise).getPage(1);
    const texte=(await page.getTextContent()).items.map(i=>i.str).filter(Boolean).join("\n");
    if(texte.trim())return texte;
    const viewport=page.getViewport({scale:2});
    const canvas=createCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height));
    await page.render({viewport,canvas,canvasContext:canvas.getContext("2d")}).promise;
    return await ocr(canvas.toBuffer("image/png"));
  }finally{await task.destroy();}
}
let erreurs=0;
const mesures=[];
try{
 for(const c of corpus){
  const debut=performance.now();
  const texte=await lire(c);
  let valeur,brut,etat;
  if(c.champ==="dialogue")valeur=prioriteDialogue(texte,["P-BETA-8842","Jordan Leroy"],true);
  else if(c.champ==="operation"){
    const op=(c.id==="commission"?lireCommissionsIntervention:lireEcheancesReleve)(texte,1)[0];
    valeur=op?.page===1 && (c.id!=="bppf"||op.fauxPositifPossible)?op.montantCentimes:null;
  }else{
    const preuve=preuveMontant(texte,c.champ);
    valeur=preuve?.centimes??null;
    if(c.fichier&&["photo","scan"].includes(c.id)&&!/[0-9]{2}/.test(texte))throw Error("OCR inexploitable "+c.id);
    const test=documenter(texte,"bulletin",{mois:c.moisPropose,[c.champ]:c.candidat});
    const accepte=c.candidat===c.attendu&&c.mois===c.moisPropose;
    if((test.champs[c.champ]??null)!==(accepte?c.attendu:null)||preuve&&preuve.periode!==c.mois)erreurs++;
    if(modele){
      const res=await lirePageIaStructuree({texte,type:"bulletin",config,fetchImpl:async(...args)=>{
        const rep=await fetch(...args);
        try{brut=JSON.parse((await rep.clone().json()).message.content)[c.champ]??null;}catch{brut=null;}
        return rep;
      }});
      etat=res.etat;
      valeur=res.champs[c.champ]??null;
      if(etat==="indisponible"||etat==="schema_invalide")erreurs++;
    }
  }
  if(valeur!==c.attendu)erreurs++;
  const mesure={id:c.id,attendu:c.attendu,brut,valeur,etat,ms:Math.round(performance.now()-debut)};
  mesures.push(mesure);
  console.log(JSON.stringify(mesure));
 }
}finally{await worker?.terminate();}
console.log(JSON.stringify({modele:modele??"sans modèle",cas:mesures.length,erreurs,abstentions:mesures.filter(m=>m.valeur==null).length,
  fauxPositifs:mesures.filter(m=>m.valeur!=null&&m.valeur!==m.attendu).length,
  manques:mesures.filter(m=>m.valeur==null&&m.attendu!=null).length}));
if(erreurs)process.exitCode=1;
