// Une seule page, une période explicite et une seule ligne étiquetée.
const canon = s => s.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().replace(/\s+/gu," ").trim();
const motifs = new Map([
  ["netImposable", /^(?:dont )?net (?:imposable|fiscal)(?: mensuel| du mois)?$/],
  ["netAvantImpot", /^net(?: a payer)? avant (?:impot(?: sur le revenu)?|prelevement a la source|pas)$/],
  ["netVerse", /^net (?:verse|paye|a payer)(?: apres impot)?$/],
  ["cumulAnnuel", /^(?:cumul annuel(?: net (?:imposable|fiscal))?|net (?:imposable|fiscal) (?:cumul annuel|annuel))$/],
  ["revenusGlobaux", /^revenus? (?:bruts? )?glob(?:al|aux)$/],
  ["revenuFiscalReference", /^revenu fiscal de reference$/],
]);
export function preuveMontant(page,champ) {
  const motif=motifs.get(champ);
  if(!motif)return null;
  const fiscal=["revenusGlobaux","revenuFiscalReference"].includes(champ);
  const periodes=new Set(), preuves=[];
  for(const brute of page.split(/\r?\n/)){
    const ligne=canon(brute);
    const date=fiscal?ligne.match(/^(?:revenus (?:de |de l'annee )?|annee fiscale *:? *)(20\d\d)$/):
      ligne.match(/^(?:periode(?: de (?:paie|paye))?|mois(?: de paie)?) *:? *(?:du )?(?:(?:\d\d\/)?(0[1-9]|1[012])\/(20\d\d)|(20\d\d)-(0[1-9]|1[012]))(?: au \d\d\/(0[1-9]|1[012])\/(20\d\d))?$/);
    if(date){
      const periode=fiscal?date[1]:(date[2]??date[3])+"-"+(date[1]??date[4]);
      if(!fiscal&&date[5]&&periode!==date[6]+"-"+date[5])return null;
      periodes.add(periode);
    }else if(!fiscal&&/^(periode|mois)\b/.test(ligne))return null;
    const m=ligne.match(/^(.+?)(?: *: *| +)((?:\d{1,3}(?: \d{3})+|\d+)[,.]\d{2})(?: ?(?:€|eur))?$/);
    if(!m||!motif.test(m[1])){
      const debut=ligne.split(/ *:| (?=[0-9])/)[0];
      if(motif.test(debut))return null;
      continue;
    }
    const centimes=Number(m[2].replace(/\D/g,""));
    if(!Number.isSafeInteger(centimes)||centimes>1e9)return null;
    preuves.push({centimes,citation:brute.trim(),valeur:m[2]});
  }
  if(periodes.size!==1||preuves.length!==1)return null;
  return {...preuves[0],periode:[...periodes][0]};
}
