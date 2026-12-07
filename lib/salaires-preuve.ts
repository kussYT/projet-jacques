import { preuveBulletin, type LotLu } from "./lecture-dossier";
import { lireNet, type RevueNet } from "./net-verifie";
import type { RolePersonne } from "./personnes";
import type { LigneSalaireClicable } from "@/app/courtier/revenus-preuve";
import { moisBulletinsSalaries } from "./checklist-pieces";

type PageInterp = {
  page: number;
  mois: string | null;
  netImposable?: number | null;
  netAvantImpot: number | null;
  netVerse: number | null;
  interpretation?: { etat: string; extraits?: { champ: string; valeur: string; citation: string }[] } | null;
};

/**
 * Lignes cliquables pour la preuve au clic — décembre N−1 + trois derniers
 * (hypothèse H-déc), par personne, avec rattachement fichier/page.
 */
export function lignesSalairesPreuve(params: {
  lot: LotLu;
  nomEmprunteur: string;
  nomCoemprunteur: string | null;
  referenceISO: string;
  revues: RevueNet[];
}): LigneSalaireClicable[] {
  const lignes: LigneSalaireClicable[] = [];
  const personnes: { role: RolePersonne; nom: string }[] = [
    { role: "emprunteur", nom: params.nomEmprunteur },
  ];
  if (params.nomCoemprunteur) {
    personnes.push({ role: "coemprunteur", nom: params.nomCoemprunteur });
  }

  for (const { role, nom } of personnes) {
    for (const periode of moisBulletinsSalaries(params.referenceISO)) {
      // Inclure aussi janvier de l’année du lot si hors fenêtre (scénario Marius).
      void periode;
    }
    const moisLot = Array.from({ length: 12 }, (_, i) =>
      `${params.lot.annee}-${String(i + 1).padStart(2, "0")}`);
    const cibles = [...new Set([...moisBulletinsSalaries(params.referenceISO), ...moisLot])];

    for (const periode of cibles) {
      const source = preuveBulletin(params.lot, role, periode, nom);
      if (!source && !moisLot.includes(periode) && !moisBulletinsSalaries(params.referenceISO).includes(periode)) {
        continue;
      }
      // Ne lister que les mois demandés OU présents dans le lot pour cette personne.
      const present = !!source;
      const demande = moisBulletinsSalaries(params.referenceISO).includes(periode);
      if (!present && !demande) continue;

      const page = source?.page as PageInterp | undefined;
      const revue = source
        ? params.revues.find((r) => r.fichier_id === source.fichier.id && r.page === source.page.page)
        : null;
      const interpNet = page ? lireNet(page.interpretation as never) : null;
      const netCentimes = revue?.montant_centimes
        ?? page?.netImposable
        ?? page?.netAvantImpot
        ?? interpNet?.montant
        ?? page?.netVerse
        ?? null;
      const citation = revue?.citation
        ?? interpNet?.citation
        ?? (page?.netImposable != null ? "Net imposable" : page?.netAvantImpot != null ? "Net avant impôt" : null);

      lignes.push({
        role,
        nom,
        periode,
        netLabel: revue ? "Net validé" : page?.netImposable != null ? "Net imposable" : "Net",
        netCentimes,
        fichierId: source?.fichier.id ?? null,
        page: source?.page.page ?? null,
        citation,
        motif: !source ? "Bulletin manquant" : revue ? "Correction humaine" : null,
      });
    }
  }

  // Garder l’ordre chronologique et limiter l’affichage aux mois utiles (demandés + janvier si présent).
  const demandes = new Set(moisBulletinsSalaries(params.referenceISO));
  return lignes
    .filter((l) => demandes.has(l.periode) || (l.periode.endsWith("-01") && l.fichierId))
    .sort((a, b) => a.role.localeCompare(b.role) || a.periode.localeCompare(b.periode));
}
