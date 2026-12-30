export const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency", currency: "EUR", maximumFractionDigits: 0,
});

export function estimation(prix: number, apport: number, duree: number, taux: number, revenu: number, charges: number, assurance = 0.30) {
  const tauxMensuel = taux / 1200;
  const mois = duree * 12;
  const facteur = tauxMensuel ? tauxMensuel / (-Math.expm1(-mois * Math.log1p(tauxMensuel))) : 1 / mois;
  const facteurAvecAssurance = facteur + assurance / 1200;
  const mensualite = Math.max(0, prix - apport) * facteurAvecAssurance;
  return {
    mensualite,
    endettement: revenu > 0 ? (mensualite + charges) / revenu * 100 : 0,
    reste: revenu - charges - mensualite,
    capacite: Math.max(0, revenu * 0.35 - charges) / facteurAvecAssurance,
  };
}

export const bulletinDemo = { revenu: 2350, periode: "Novembre 2026" };

// Taux fixe, échéances à terme échu, assurance sur le capital initial.
// Tous les montants retournés sont en centimes. La dernière échéance solde le prêt.
export function echeancier(capital: number, ans: number, taux: number, assurance: number) {
  if (![capital,ans,taux,assurance].every(Number.isFinite) || capital <= 0 || capital > 3e9 ||
      !Number.isInteger(ans) || ans < 1 || ans > 50 || taux < 0 || taux > 100 || assurance < 0 || assurance > 100)
    throw new RangeError("Paramètres de prêt invalides");
  const initial = Math.round(capital*100);
  const fixe = Math.round(estimation(initial/100,0,ans,taux,0,0,0).mensualite*100);
  const prime = Math.round(initial*assurance/1200);
  let solde = initial, interets = 0, primes = 0;
  const lignes = [];
  for (let mois=1; mois<=ans*12 && solde>0; mois++) {
    const interet = Math.round(solde*taux/1200);
    const amorti = mois===ans*12 ? solde : Math.min(solde,Math.max(0,fixe-interet));
    solde -= amorti;
    interets += interet;
    primes += prime;
    lignes.push({mois, amorti, interet, prime, paiement:amorti+interet+prime, solde});
  }
  return {initial,ans,taux,assurance,lignes,interets,primes,cout:interets+primes,mensualite:lignes[0]?.paiement ?? 0};
}

type Encours = {capital:number; mensualite:number; mois:number};
export function regrouper(credits:Encours[], ans:number, taux:number, assurance:number, frais:number) {
  // Les entrées monétaires sont en centimes et les mensualités incluent l’assurance.
  if (credits.length<2 || credits.length>5 || !Number.isSafeInteger(frais) || frais<0 ||
    credits.some(c=>![c.capital,c.mensualite,c.mois].every(n=>Number.isSafeInteger(n)&&n>0)
      || c.mois>600 || !Number.isSafeInteger(c.mensualite*c.mois) || c.mensualite*c.mois<c.capital))
    throw new RangeError("Échéances incohérentes");
  const capital = credits.reduce((s,c)=>s+c.capital,0);
  const actuel = credits.reduce((s,c)=>s+c.mensualite,0);
  const reste = credits.reduce((s,c)=>s+c.mensualite*c.mois,0);
  const duree = Math.max(...credits.map(c=>c.mois));
  const pret = echeancier((capital+frais)/100,ans,taux,assurance);
  const total = pret.initial + pret.cout;
  return {capital,actuel,reste,duree,pret,total,variation:total-reste,delta:pret.mensualite-actuel};
}
