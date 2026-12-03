export const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency", currency: "EUR", maximumFractionDigits: 0,
});

export function estimation(prix: number, apport: number, duree: number, taux: number, revenu: number, charges: number) {
  const tauxMensuel = taux / 1200;
  const mois = duree * 12;
  const facteur = tauxMensuel ? tauxMensuel / (1 - (1 + tauxMensuel) ** -mois) : 1 / mois;
  const facteurAvecAssurance = facteur + 0.003 / 12;
  const mensualite = Math.max(0, prix - apport) * facteurAvecAssurance;
  return {
    mensualite,
    endettement: revenu > 0 ? (mensualite + charges) / revenu * 100 : 0,
    reste: revenu - charges - mensualite,
    capacite: Math.max(0, revenu * 0.35 - charges) / facteurAvecAssurance,
  };
}

export const bulletinDemo = { revenu: 2350, periode: "Novembre 2026" };
