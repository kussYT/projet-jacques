export const rubriques = {
  bases: "Revenus mensuels du dossier",
  commissions: "Commissions d’intervention",
  anciennete: "Ancienneté déclarée",
  resume: "Résumé du dossier",
  mensualite: "Mensualités et charges",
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
  if (/commission|frais d.intervention/.test(q)) return "commissions";
  if (/anciennete|embauche|date d.entree/.test(q)) return "anciennete";
  if (/resum|synthese|recapitul/.test(q)) return "resume";
  if (/mensualit|charges mensuelles/.test(q)) return "mensualite";
  if (/manqu|reclamer|relanc|completer/.test(q)) return "pieces";
  if (/verifi|ecart|prime|controle|anomal|incoher|diverg|alerte/.test(q)) return "controles";
  if (/tableau|amortissement|echeancier/.test(q)) return "pieces";
  if (/revenu|salaire/.test(q) && /reten|mensuel|foyer|declar|total/.test(q)) return "bases";
  if (/credit|pret\b|echeance|bppf|emprunt\b/.test(q)) return "credits";
  if (/compte|debit|virement|releve|operation|decouvert|commission/.test(q)) return "comptes";
  if (/salaire|revenu|bulletin|paie|net imposable/.test(q)) return "revenus";
  if (/piece|justificatif|document/.test(q)) return "pieces";
  return "aide";
}

/** Les noms et codes restent dans la vue. Aucun historique n'est envoyé au modèle. */
export function prioriteDialogue(question:string, entites:string[], precedent:boolean) {
  const mots=(s:string)=>s.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const tokens=mots(question);
  if(entites.some(e=>mots(e).some(t=>t.length>=3&&tokens.includes(t))))return true;
  const texte=tokens.join(" ");
  return /\b(source|sources|preuve|preuves|origine|provient|vient|cette|celle|celui|ce|ses|foyer|emprunteur|coemprunteur)\b|\bd ou\b/.test(texte)
    || (precedent && (classerQuestion(question)==="aide" || /^(et|pour)\b/.test(texte)));
}
