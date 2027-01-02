// Exécution locale uniquement. Aucun fichier client ni accès à la base.
import { lirePageIaStructuree, lireConfigOllama } from "../lib/double-lecture.ts";
import { lireChamps } from "../lib/lecture-dossier.ts";
const corpus = [
  ["bulletin","JANVIER 2026\nNET IMPOSABLE 2 300,00\nNET VERSE 2 100,00", {netVerse:210000, netImposable:230000, cumulAnnuel:null}],
  ["bulletin","DECEMBRE 2025\nNET IMPOSABLE 2 400,50\nCUMUL NET IMPOSABLE 28 806,00", {netImposable:240050,cumulAnnuel:2880600,netVerse:null}],
  ["bulletin","NET FISCAL MENSUEL 1 800,10\nNET A PAYER AVANT IMPOT 1 700,00", {netImposable:180010,netAvantImpot:170000,netVerse:null}],
  ["fiscal","AVIS D'IMPOT 2026\nREVENU FISCAL DE REFERENCE 39 800,00\nREVENU IMPOSABLE 36 500,00",{revenuFiscalReference:3980000,netImposable:3650000}],
];
for(const modele of ["regles",...process.argv.slice(2)]) {
  const config = lireConfigOllama();
  if (modele !== "regles" && (!config.active || !/^[a-z0-9._:-]+$/i.test(modele) || /cloud/i.test(modele))) throw Error("Modèle local requis");
  const mesures = {modele, exact:0, faux:0, absents:0, ajouts:0, indisponibles:0, ms:[]};
  for (const [type,texte,attendu] of corpus) {
    const t = performance.now();
    const r = modele === "regles" ? {etat:"lu",champs:lireChamps(texte,1,"PDF",{typePiece:type})} :
      await lirePageIaStructuree({texte,type,config:{...config,modele}});
    mesures.ms.push(Math.round(performance.now()-t));
    if(r.etat !== "lu") mesures.indisponibles++;
    for(const [cle,v] of Object.entries(attendu)) {
      const lu = r.champs[cle] ?? null;
      if (v === null) { if(lu!==null) mesures.ajouts++; }
      else mesures[lu===null?"absents":lu===v?"exact":"faux"]++;
    }
  }
  console.log(JSON.stringify(mesures));
}
