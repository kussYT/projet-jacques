// Exemples HT sur un mois. Les coûts portent sur tous les dossiers ouverts.
const [cabinets, ouverts, finalises, coutUnitaire, fixes] = process.argv.slice(2).map(Number);
if (![cabinets, ouverts, finalises].every(Number.isSafeInteger) ||
    ![cabinets, ouverts, finalises, coutUnitaire, fixes].every(x => Number.isFinite(x) && x >= 0)
    || finalises > ouverts || !cabinets) {
  throw new Error("Usage : node scripts/economie-demo.mjs cabinets ouverts finalisés coûtParDossier fraisFixes");
}
const variables = Math.round(ouverts * coutUnitaire * 100) / 100;
const prix = {"Abonnement 30 €":cabinets * 30, "50 € par dossier finalisé":finalises * 50,
  "100 € par dossier finalisé":finalises * 100};
console.table(Object.entries(prix).map(([hypothese, ca]) => ({
  hypothese, ca, variables, margeSurCoutsVariables: (ca - variables).toFixed(2),
  soldeAvantAutresCouts: (ca - variables - fixes).toFixed(2),
})));
