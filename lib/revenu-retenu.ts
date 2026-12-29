import { moisBulletinsSalaries } from "./checklist-pieces";
import { preuveBulletin, type LotLu } from "./lecture-dossier";
import type { RevueNet } from "./net-verifie";
import type { RolePersonne } from "./personnes";

/** Écart relatif au-delà duquel on alerte (hypothèse démo — non validée Jacques). */
export const SEUIL_ALERTE_ECART = 0.35;
/** Écart absolu minimal (centimes) pour déclencher l’alerte. */
export const SEUIL_ALERTE_ABS_CENTIMES = 50_000; // 500 €

export type MoisRetenu = {
  periode: string;
  montantCentimes: number | null;
  source: "validation_humaine" | "proposition" | "manquant";
  entreDansCalcul: boolean;
};

export type RevenuRetenuPersonne = {
  role: RolePersonne;
  nom: string;
  declareCentimes: number;
  /** Moyenne des mois validés dans la fenêtre H-déc (hypothèse H-base). */
  retenuCentimes: number | null;
  regle: string;
  mois: MoisRetenu[];
  alertes: string[];
};

function derniereRevue(revues: RevueNet[], fichierId: string, page: number) {
  return revues.find((r) => r.fichier_id === fichierId && r.page === page) ?? null;
}

function euros(centimes: number) {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(centimes / 100);
}

/**
 * Hypothèse H-base (Phase 2, non validée) : revenu retenu = moyenne des nets
 * **validés humainement** sur la fenêtre décembre N−1 + trois derniers mois (H-déc).
 * Un mois corrigé hors fenêtre (ex. janvier hors 3 derniers) n’entre pas dans la moyenne
 * — on le signale explicitement.
 */
export function calculerRevenuRetenu(params: {
  lot: LotLu;
  nomEmprunteur: string;
  nomCoemprunteur: string | null;
  revenuDeclare: number;
  revenuDeclareCo: number;
  referenceISO: string;
  revues: RevueNet[];
}): RevenuRetenuPersonne[] {
  const fenetre = moisBulletinsSalaries(params.referenceISO);
  const personnes: { role: RolePersonne; nom: string; declare: number }[] = [
    { role: "emprunteur", nom: params.nomEmprunteur, declare: params.revenuDeclare },
  ];
  if (params.nomCoemprunteur) {
    personnes.push({
      role: "coemprunteur",
      nom: params.nomCoemprunteur,
      declare: params.revenuDeclareCo,
    });
  }

  return personnes.map(({ role, nom, declare }) => {
    const mois: MoisRetenu[] = fenetre.map((periode) => {
      const source = preuveBulletin(params.lot, role, periode, nom);
      if (!source) {
        return { periode, montantCentimes: null, source: "manquant", entreDansCalcul: false };
      }
      const revue = derniereRevue(params.revues, source.fichier.id, source.page.page);
      if (revue && revue.montant_centimes != null) {
        return {
          periode,
          montantCentimes: revue.montant_centimes,
          source: "validation_humaine",
          entreDansCalcul: true,
        };
      }
      const proposition = source.page.netImposable ?? source.page.netAvantImpot ?? null;
      return {
        periode,
        montantCentimes: proposition,
        source: "proposition",
        entreDansCalcul: false,
      };
    });

    // Validations hors fenêtre (ex. janvier affiché mais hors H-déc) — signaler
    const alertes: string[] = [];
    const horsFenetre = params.lot.fichiers
      .filter((f) => f.type === "bulletin" && (f.personneRole ?? "emprunteur") === role)
      .flatMap((fichier) => fichier.pages.map((page) => ({ fichier, page })))
      .filter(({ page }) => page.mois && !fenetre.includes(page.mois));

    for (const { fichier, page } of horsFenetre) {
      const revue = derniereRevue(params.revues, fichier.id, page.page);
      if (revue?.montant_centimes != null && page.mois) {
        alertes.push(
          `Correction sur ${page.mois} (${euros(revue.montant_centimes)}) hors fenêtre H-déc `
          + `(${fenetre.join(", ")}) — n’entre pas dans le revenu retenu (hypothèse H-base).`,
        );
      }
    }

    const valides = mois.filter((m) => m.entreDansCalcul && m.montantCentimes != null);
    const retenuCentimes = valides.length
      ? Math.round(valides.reduce((s, m) => s + (m.montantCentimes ?? 0), 0) / valides.length)
      : null;

    const declareCentimes = declare * 100;
    if (retenuCentimes != null) {
      const ecart = Math.abs(retenuCentimes - declareCentimes);
      const relatif = declareCentimes > 0 ? ecart / declareCentimes : 1;
      if (ecart >= SEUIL_ALERTE_ABS_CENTIMES && relatif >= SEUIL_ALERTE_ECART) {
        alertes.push(
          `Écart aberrant : retenu ${euros(retenuCentimes)} vs déclaré ${euros(declareCentimes)} `
          + `(+${Math.round(relatif * 100)} %). Vérifier avant de valider la pré-étude.`,
        );
      }
    }

    // Aussi alerter si une validation dans la fenêtre est aberrante vs déclaré
    for (const m of valides) {
      if (m.montantCentimes == null) continue;
      const ecart = Math.abs(m.montantCentimes - declareCentimes);
      const relatif = declareCentimes > 0 ? ecart / declareCentimes : 1;
      if (ecart >= SEUIL_ALERTE_ABS_CENTIMES && relatif >= SEUIL_ALERTE_ECART) {
        alertes.push(
          `Mois ${m.periode} validé à ${euros(m.montantCentimes)} — écart fort vs déclaré `
          + `${euros(declareCentimes)}.`,
        );
      }
    }

    const regle = valides.length
      ? `Hypothèse H-base : moyenne de ${valides.length} mois validé(s) sur [${fenetre.join(", ")}].`
      : `Hypothèse H-base : aucun mois validé sur [${fenetre.join(", ")}] — affichage du déclaré en attendant.`;

    return {
      role,
      nom,
      declareCentimes,
      retenuCentimes,
      regle,
      mois,
      alertes: [...new Set(alertes)],
    };
  });
}

/** Montants mensuels (euros entiers) pour la calculette d’estimation. */
export function montantsFoyerPourEstimation(
  lignes: RevenuRetenuPersonne[],
): { emprunteur: number; coemprunteur: number; source: "retenu_valide" | "partiel" | "declare" } {
  const emp = lignes.find((l) => l.role === "emprunteur");
  const co = lignes.find((l) => l.role === "coemprunteur");
  const complet = lignes.length > 0 && lignes.every(l => l.retenuCentimes != null
    && l.mois.length > 0 && l.mois.every(m => m.entreDansCalcul && m.montantCentimes != null));
  const aValide = lignes.some((l) => l.retenuCentimes != null);
  return {
    emprunteur: emp?.retenuCentimes != null
      ? Math.round(emp.retenuCentimes / 100)
      : Math.round((emp?.declareCentimes ?? 0) / 100),
    coemprunteur: co?.retenuCentimes != null
      ? Math.round(co.retenuCentimes / 100)
      : Math.round((co?.declareCentimes ?? 0) / 100),
    source: complet ? "retenu_valide" : aValide ? "partiel" : "declare",
  };
}
