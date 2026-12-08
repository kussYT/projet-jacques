/**
 * Export de transfert mesuré (JACQ-51 / JACQ-53) — format réutilisable.
 * Aucune API Cifacil. Données fictives uniquement.
 */

export const SCHEMA_TRANSFERT = "jacques-transfert-v1" as const;

export type ChampVerifie = {
  zone: string;
  champ: string;
  valeur: string;
  unite?: string;
  source: string;
  page?: number;
  statutRevue: string;
  verifiePar?: string;
  verifieLe?: string;
};

export type PieceInventaire = {
  pieceId: string;
  categorie: string;
  libelle: string;
  personneRole: string;
  mois: string | null;
  nomFichier: string;
  pages: number;
  cheminFixture?: string;
  etat: string;
};

export type EvenementJournal = {
  at: string;
  acteur: string;
  evenement: string;
  detail: string;
};

export type DossierFictifTransfert = {
  dossierId: string;
  reference: string;
  ouvertLe: string;
  cabinetId: string;
  agenceId?: string | null;
  statut: string;
  personnes: Array<Record<string, string>>;
  champsVerifies: ChampVerifie[];
  pieces: PieceInventaire[];
  journal: EvenementJournal[];
  mesureRessaisie?: {
    champsMappes: number;
    champsEncoreManuelsEstimes: number;
    piecesClassees: number;
    note?: string;
  };
};

export type ExportTransfert = {
  schema: typeof SCHEMA_TRANSFERT;
  exporteLe: string;
  avertissement: string;
  dossier: {
    dossierId: string;
    reference: string;
    ouvertLe: string;
    cabinetId: string;
    agenceId: string | null;
    statut: string;
  };
  personnes: DossierFictifTransfert["personnes"];
  champsVerifies: ChampVerifie[];
  pieces: Array<Omit<PieceInventaire, "cheminFixture"> & { referenceLocale: string }>;
  journal: EvenementJournal[];
  mesureRessaisie: {
    champsVerifiesExportes: number;
    champsEncoreManuelsEstimes: number;
    piecesInventoriees: number;
    gapsEstimes: number;
    note: string;
  };
  cifacil: {
    integrationApi: false;
    reprise: "manuelle";
  };
};

const AVERTISSEMENT =
  "Export fictif de mesure — aucune intégration API Cifacil ; ne contient pas les binaires des pièces.";

export function construireExportTransfert(
  dossier: DossierFictifTransfert,
  exporteLe = new Date().toISOString(),
): ExportTransfert {
  const manuels = dossier.mesureRessaisie?.champsEncoreManuelsEstimes ?? 0;
  const mappes = dossier.champsVerifies.length;

  return {
    schema: SCHEMA_TRANSFERT,
    exporteLe,
    avertissement: AVERTISSEMENT,
    dossier: {
      dossierId: dossier.dossierId,
      reference: dossier.reference,
      ouvertLe: dossier.ouvertLe,
      cabinetId: dossier.cabinetId,
      agenceId: dossier.agenceId ?? null,
      statut: dossier.statut,
    },
    personnes: dossier.personnes,
    champsVerifies: dossier.champsVerifies.map((c) => ({ ...c })),
    pieces: dossier.pieces.map((p) => ({
      pieceId: p.pieceId,
      categorie: p.categorie,
      libelle: p.libelle,
      personneRole: p.personneRole,
      mois: p.mois,
      nomFichier: p.nomFichier,
      pages: p.pages,
      etat: p.etat,
      referenceLocale: p.cheminFixture ?? p.nomFichier,
    })),
    journal: dossier.journal.map((e) => ({ ...e })),
    mesureRessaisie: {
      champsVerifiesExportes: mappes,
      champsEncoreManuelsEstimes: manuels,
      piecesInventoriees: dossier.pieces.length,
      gapsEstimes: manuels,
      note:
        dossier.mesureRessaisie?.note ??
        "Mesure indicative — à confirmer avec Jacques sur reprise manuelle.",
    },
    cifacil: {
      integrationApi: false,
      reprise: "manuelle",
    },
  };
}

export function exportTransfertJson(dossier: DossierFictifTransfert, exporteLe?: string): string {
  return `${JSON.stringify(construireExportTransfert(dossier, exporteLe), null, 2)}\n`;
}

/** Inventaire CSV des pièces (sans formule spreadsheet — préfixe apostrophe si besoin). */
export function inventairePiecesCsv(pieces: PieceInventaire[]): string {
  const header = "pieceId,categorie,libelle,personneRole,mois,nomFichier,pages,etat";
  const lignes = pieces.map((p) =>
    [
      p.pieceId,
      p.categorie,
      csvCell(p.libelle),
      p.personneRole,
      p.mois ?? "",
      csvCell(p.nomFichier),
      String(p.pages),
      p.etat,
    ].join(","),
  );
  return [header, ...lignes].join("\n") + "\n";
}

function csvCell(value: string): string {
  const safe = value.startsWith("=") || value.startsWith("+") || value.startsWith("-") || value.startsWith("@")
    ? `'${value}`
    : value;
  if (/[",\n]/.test(safe)) return `"${safe.replace(/"/g, '""')}"`;
  return safe;
}

export function journalExportEvenement(acteur: string, dossierId: string, at = new Date().toISOString()): EvenementJournal {
  return {
    at,
    acteur,
    evenement: "export_transfert",
    detail: `Export ${SCHEMA_TRANSFERT} dossier ${dossierId} — sans API Cifacil`,
  };
}
