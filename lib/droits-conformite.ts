/**
 * Gardes droits pour actions Phase 6 (export, purge, partage, registre).
 * Aucune API Cifacil — contrôle purement local sur la matrice Phase 5.
 */
import { autoriser, motifRefus, type ContexteDroit } from "./droits";
import {
  construireExportTransfert,
  journalExportEvenement,
  type DossierFictifTransfert,
  type ExportTransfert,
  type EvenementJournal,
} from "./export-transfert";
import { purgerDossier, type MagasinDossier, type RapportPurge } from "./purge-dossier";
import {
  creerPartage,
  transmettre,
  revoquer,
  type PartageBancaire,
} from "./partage-bancaire";
import {
  exporterRegistreJson,
  type RegistreDraft,
} from "./registre-traitements";

export type ResultatDroit<T> =
  | { ok: true; valeur: T }
  | { ok: false; motif: string };

export function exigerExportTransfert(
  ctx: ContexteDroit,
  dossier: DossierFictifTransfert,
  acteur: string,
  exporteLe?: string,
): ResultatDroit<{ export: ExportTransfert; evenement: EvenementJournal }> {
  if (!autoriser(ctx, "exporter_transfert")) {
    return { ok: false, motif: motifRefus(ctx, "exporter_transfert") };
  }
  const exp = construireExportTransfert(dossier, exporteLe);
  return {
    ok: true,
    valeur: {
      export: exp,
      evenement: journalExportEvenement(acteur, dossier.dossierId, exporteLe),
    },
  };
}

export function exigerPurgeDossier(
  ctx: ContexteDroit,
  magasin: MagasinDossier,
  dossierId: string,
  acteur: string,
  at?: string,
): ResultatDroit<RapportPurge> {
  if (!autoriser(ctx, "purger_dossier")) {
    return { ok: false, motif: motifRefus(ctx, "purger_dossier") };
  }
  return { ok: true, valeur: purgerDossier(magasin, dossierId, acteur, at) };
}

export function exigerExportRegistre(
  ctx: ContexteDroit,
  registre: RegistreDraft,
): ResultatDroit<string> {
  if (!autoriser(ctx, "exporter_registre")) {
    return { ok: false, motif: motifRefus(ctx, "exporter_registre") };
  }
  return { ok: true, valeur: exporterRegistreJson(registre) };
}

export function exigerCreerPartage(
  ctx: ContexteDroit,
  params: Parameters<typeof creerPartage>[0],
): ResultatDroit<PartageBancaire> {
  if (!autoriser(ctx, "partage_bancaire")) {
    return { ok: false, motif: motifRefus(ctx, "partage_bancaire") };
  }
  try {
    return { ok: true, valeur: creerPartage(params) };
  } catch (e) {
    return { ok: false, motif: e instanceof Error ? e.message : "Création partage refusée." };
  }
}

export function exigerTransmettrePartage(
  ctx: ContexteDroit,
  partage: PartageBancaire,
  at?: string,
): ResultatDroit<PartageBancaire> {
  if (!autoriser(ctx, "partage_bancaire") || !autoriser(ctx, "envoi")) {
    return { ok: false, motif: motifRefus(ctx, "partage_bancaire") || motifRefus(ctx, "envoi") };
  }
  try {
    return { ok: true, valeur: transmettre(partage, at) };
  } catch (e) {
    return { ok: false, motif: e instanceof Error ? e.message : "Transmission refusée." };
  }
}

export function exigerRevoquerPartage(
  ctx: ContexteDroit,
  partage: PartageBancaire,
  at?: string,
): ResultatDroit<PartageBancaire> {
  if (!autoriser(ctx, "partage_bancaire")) {
    return { ok: false, motif: motifRefus(ctx, "partage_bancaire") };
  }
  return { ok: true, valeur: revoquer(partage, at) };
}
