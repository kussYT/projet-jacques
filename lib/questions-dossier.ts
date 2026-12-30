export const rubriques = {
  pieces: "Pièces manquantes",
  comptes: "Indices bancaires",
  controles: "Points à vérifier",
  revenus: "Bulletins de salaire",
  credits: "Échéances et crédits possibles",
};
export type Rubrique = keyof typeof rubriques;

export function classerQuestion(question: string) {
  const q = question.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
  if (/octroi|accepter|accorder|refuser|solvab|financable|eligible|decision|score|accord de|peut.il emprunter/.test(q)) return "decision";
  if (/manqu|reclamer|relanc|completer/.test(q)) return "pieces";
  if (/verifi|ecart|prime|controle|anomal|incoher|diverg|alerte/.test(q)) return "controles";
  if (/credit|pret\b|echeance|bppf|emprunt/.test(q)) return "credits";
  if (/compte|debit|virement|releve|operation|decouvert|commission/.test(q)) return "comptes";
  if (/salaire|revenu|bulletin|paie|net imposable/.test(q)) return "revenus";
  if (/piece|justificatif|document/.test(q)) return "pieces";
  return "aide";
}
