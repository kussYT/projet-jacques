/** Rôles de rattachement pièce ↔ personne (JACQ-21 / preuve au clic). */
export const rolesPersonne = {
  emprunteur: "Emprunteur",
  coemprunteur: "Co-emprunteur",
  commun: "Pièce commune",
} as const;

export type RolePersonne = keyof typeof rolesPersonne;

export const situationsFamiliales = {
  celibataire: "Célibataire",
  marie: "Marié(e) / pacsé(e)",
  concubinage: "Concubinage",
  divorce: "Divorcé(e) / séparé(e)",
  veuf: "Veuf(ve)",
} as const;

/** Cabinets fictifs de démo — jamais de cabinet réel. */
export const cabinetsDemo = {
  "cabinet-fictif-nord": "Cabinet fictif Nord — démo",
  "cabinet-fictif-sud": "Cabinet fictif Sud — démo",
  "cabinet-fictif-ouest": "Cabinet fictif Ouest — démo",
} as const;

export function estRolePersonne(valeur: string): valeur is RolePersonne {
  return Object.hasOwn(rolesPersonne, valeur);
}
