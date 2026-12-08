import { moisBulletinsSalaries } from "./checklist-pieces";
import { euroCentimes, preuveBulletin, type LotLu, titulaire } from "./lecture-dossier";
import type { RevueNet } from "./net-verifie";
import type { RolePersonne } from "./personnes";

export type LigneRapprochement = {
  role: RolePersonne;
  nom: string;
  declare: number | null;
  netDecembre: number | null;
  cumulAnnuel: number | null;
  fiscal: number | null;
  /** Moyenne des mois validés humains sur la fenêtre H-déc (hypothèse H-base). */
  retenu: number | null;
  explications: string[];
};

function derniereRevue(revues: RevueNet[], fichierId: string, page: number) {
  return revues.find((revue) => revue.fichier_id === fichierId && revue.page === page) ?? null;
}

/**
 * Hypothèse H-base (non validée) : comparer déclaré, net décembre, cumul bulletin
 * et fiscale ; seuls les montants validés (revues_net) sur la fenêtre H-déc alimentent `retenu`.
 */
export function rapprocherRevenus(params: {
  lot: LotLu;
  nomEmprunteur: string;
  nomCoemprunteur: string | null;
  revenuDeclare: number;
  revenuDeclareCo: number;
  revenuFiscal: number | null;
  revenuFiscalCo: number | null;
  revues: RevueNet[];
  anneeReference: number;
  referenceISO?: string;
}): LigneRapprochement[] {
  const lignes: LigneRapprochement[] = [];
  const personnes: { role: RolePersonne; nom: string; declare: number; fiscal: number | null }[] = [
    { role: "emprunteur", nom: params.nomEmprunteur, declare: params.revenuDeclare, fiscal: params.revenuFiscal },
  ];
  if (params.nomCoemprunteur) {
    personnes.push({
      role: "coemprunteur",
      nom: params.nomCoemprunteur,
      declare: params.revenuDeclareCo,
      fiscal: params.revenuFiscalCo,
    });
  }

  for (const personne of personnes) {
    const bulletins = params.lot.fichiers.filter((f) =>
      f.type === "bulletin" && (f.personneRole ?? "emprunteur") === personne.role,
    );
    const pages = bulletins.flatMap((fichier) => fichier.pages.map((page) => ({ fichier, page })));
    const concordantes = pages.filter(({ page }) => titulaire(page, personne.nom) === "Concorde");
    const decembre = concordantes.find(({ page }) => page.mois === `${params.anneeReference - 1}-12`)
      ?? concordantes.find(({ page }) => page.mois?.endsWith("-12"));
    const netDecembre = decembre?.page.netImposable ?? decembre?.page.netAvantImpot ?? null;
    const cumulAnnuel = concordantes
      .map(({ page }) => page.cumulAnnuel)
      .find((valeur) => valeur != null) ?? null;

    const explications: string[] = [];
    if (netDecembre != null && personne.declare > 0) {
      const ecart = Math.abs(netDecembre - personne.declare * 100);
      if (ecart > 100) {
        explications.push(
          `Écart déclaré (${euroCentimes(personne.declare * 100)}) vs net décembre (${euroCentimes(netDecembre)}).`,
        );
      }
    }
    if (cumulAnnuel != null && netDecembre != null) {
      const annualise = netDecembre * 12;
      if (Math.abs(cumulAnnuel - annualise) > 500) {
        explications.push(
          `Cumul annuel bulletin (${euroCentimes(cumulAnnuel)}) ≠ 12× décembre (${euroCentimes(annualise)}) — vérifier primes / entrée.`,
        );
      }
    }
    if (personne.fiscal != null && cumulAnnuel != null) {
      const fiscalAnnuel = Math.round(personne.fiscal * 12 * 100);
      if (Math.abs(fiscalAnnuel - cumulAnnuel) > 1000) {
        explications.push(
          `Écart fiscal mensuel×12 vs cumul bulletin — à expliquer avant validation.`,
        );
      }
    }
    if (!explications.length) {
      explications.push("Aucun écart automatique détecté (hypothèses de comparaison Phase 2).");
    }

    let retenu: number | null = null;
    const fenetre = params.referenceISO ? moisBulletinsSalaries(params.referenceISO) : [];
    if (fenetre.length) {
      const valides: number[] = [];
      for (const periode of fenetre) {
        const source = preuveBulletin(params.lot, personne.role, periode, personne.nom);
        if (!source) continue;
        const revue = derniereRevue(params.revues, source.fichier.id, source.page.page);
        if (revue?.montant_centimes != null) valides.push(revue.montant_centimes);
      }
      if (valides.length) {
        retenu = Math.round(valides.reduce((s, v) => s + v, 0) / valides.length);
        explications.unshift(
          `Retenu H-base = moyenne de ${valides.length} mois validé(s) sur [${fenetre.join(", ")}].`,
        );
      } else {
        explications.unshift(
          `Aucun mois validé sur [${fenetre.join(", ")}] — retenu non calculé (hypothèse H-base).`,
        );
      }
    } else if (decembre) {
      const revue = derniereRevue(params.revues, decembre.fichier.id, decembre.page.page);
      if (revue?.montant_centimes != null) retenu = revue.montant_centimes;
    }

    lignes.push({
      role: personne.role,
      nom: personne.nom,
      declare: personne.declare * 100,
      netDecembre,
      cumulAnnuel,
      fiscal: personne.fiscal == null ? null : Math.round(personne.fiscal * 100),
      retenu,
      explications,
    });
  }
  return lignes;
}
