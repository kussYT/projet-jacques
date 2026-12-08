/**
 * Registre des traitements exportable (JACQ-58) + inventaire prestataires (JACQ-59).
 * Draft non validé — export JSON/CSV uniquement.
 */

export type TraitementRegistre = {
  id: string;
  finalite: string;
  categoriesDonnees: string[];
  destinataires: string[];
  baseHypothese: string;
  conservationHypothese: string;
  responsableAClarifier: string;
};

export type RegistreDraft = {
  schema: string;
  statut: string;
  misAJourLe: string;
  avertissement?: string;
  traitements: TraitementRegistre[];
};

export type Prestataire = {
  id: string;
  nom: string;
  role: string;
  paysHypothese: string;
  donnees: string;
  entrainementIa: boolean;
  contratArt28: string;
  clausesManquantes: string[];
};

export type InventairePrestataires = {
  schema: string;
  statut: string;
  misAJourLe: string;
  choixIa: {
    moteur: string;
    endpoint: string;
    iaExterne: boolean;
    note: string;
  };
  prestataires: Prestataire[];
};

export function exporterRegistreJson(registre: RegistreDraft): string {
  const copie = {
    ...registre,
    avertissement:
      registre.avertissement ??
      "Draft non validé DPO — hypothèses uniquement.",
  };
  return `${JSON.stringify(copie, null, 2)}\n`;
}

export function exporterRegistreCsv(registre: RegistreDraft): string {
  const header =
    "id,finalite,categoriesDonnees,destinataires,baseHypothese,conservationHypothese,responsableAClarifier";
  const lignes = registre.traitements.map((t) =>
    [
      t.id,
      csv(t.finalite),
      csv(t.categoriesDonnees.join("|")),
      csv(t.destinataires.join("|")),
      csv(t.baseHypothese),
      csv(t.conservationHypothese),
      csv(t.responsableAClarifier),
    ].join(","),
  );
  return [header, ...lignes].join("\n") + "\n";
}

export function listerClausesManquantes(inv: InventairePrestataires): Array<{ id: string; nom: string; clauses: string[] }> {
  return inv.prestataires
    .filter((p) => p.clausesManquantes.length > 0)
    .map((p) => ({ id: p.id, nom: p.nom, clauses: [...p.clausesManquantes] }));
}

export function confirmerOllamaLocalSansIaExterne(inv: InventairePrestataires): boolean {
  return inv.choixIa.moteur === "ollama_local" && inv.choixIa.iaExterne === false;
}

function csv(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}
