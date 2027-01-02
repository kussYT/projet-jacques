/**
 * Accès cabinets / agences / membres (JACQ-43, 45, 49, 50).
 */
import { database } from "./db";
import type { ActeurDemo } from "./acteur-demo";
import { autoriser, type ActionAcces, type ContexteDroit } from "./droits";

export type CabinetRow = {
  id: string;
  nom: string;
  siege: string | null;
  siret: string | null;
  orias: string | null;
  justification: string | null;
  verifieLe: string | null;
  revuePeriodiqueLe: string | null;
};

export type MembreRow = {
  id: string;
  cabinetId: string;
  code: string;
  nom: string;
  role: string;
  actif: boolean;
  revoqueLe: string | null;
  invitationStatut: string;
  invitationExpireLe: string | null;
};

export type AgenceRow = {
  id: string;
  nom: string;
  cabinetId: string;
  invitationStatut: string;
};

export function contexteDepuisActeur(
  acteur: ActeurDemo,
  dossier: { cabinetId: string | null; agenceId: string | null },
  opts: { estProprietaireClient?: boolean } = {},
): ContexteDroit {
  return {
    role: acteur.role,
    cabinetId: acteur.cabinetId,
    agenceId: acteur.agenceId,
    revoque: acteur.revoque,
    dossierCabinetId: dossier.cabinetId,
    dossierAgenceId: dossier.agenceId,
    estProprietaireClient: opts.estProprietaireClient,
  };
}

export function peut(acteur: ActeurDemo, action: ActionAcces, dossier: {
  cabinetId: string | null;
  agenceId: string | null;
}, opts?: { estProprietaireClient?: boolean }) {
  return autoriser(contexteDepuisActeur(acteur, dossier, opts), action);
}

export async function listerCabinets(): Promise<CabinetRow[]> {
  const db = await database();
  const { rows } = await db.query(
    `SELECT id, nom, siege, siret, orias, justification,
            verifie_le, revue_periodique_le
     FROM cabinets ORDER BY nom`,
  );
  return rows.map((r) => ({
    id: r.id,
    nom: r.nom,
    siege: r.siege,
    siret: r.siret,
    orias: r.orias,
    justification: r.justification,
    verifieLe: r.verifie_le ? new Date(r.verifie_le).toISOString() : null,
    revuePeriodiqueLe: r.revue_periodique_le ? new Date(r.revue_periodique_le).toISOString() : null,
  }));
}

export async function cabinetParId(id: string): Promise<CabinetRow | null> {
  const db = await database();
  const { rows } = await db.query(
    `SELECT id, nom, siege, siret, orias, justification, verifie_le, revue_periodique_le
     FROM cabinets WHERE id = $1`,
    [id],
  );
  const r = rows[0];
  if (!r) return null;
  return {
    id: r.id,
    nom: r.nom,
    siege: r.siege,
    siret: r.siret,
    orias: r.orias,
    justification: r.justification,
    verifieLe: r.verifie_le ? new Date(r.verifie_le).toISOString() : null,
    revuePeriodiqueLe: r.revue_periodique_le ? new Date(r.revue_periodique_le).toISOString() : null,
  };
}

export async function membresDuCabinet(cabinetId: string): Promise<MembreRow[]> {
  const db = await database();
  const { rows } = await db.query(
    `SELECT id, cabinet_id, code, nom, role, actif, revoque_le, invitation_statut, invitation_expire_le
     FROM cabinet_membres WHERE cabinet_id = $1 ORDER BY role, nom`,
    [cabinetId],
  );
  return rows.map((r) => ({
    id: r.id,
    cabinetId: r.cabinet_id,
    code: r.code,
    nom: r.nom,
    role: r.role,
    actif: r.actif,
    revoqueLe: r.revoque_le ? new Date(r.revoque_le).toISOString() : null,
    invitationStatut: r.invitation_statut,
    invitationExpireLe: r.invitation_expire_le ? new Date(r.invitation_expire_le).toISOString() : null,
  }));
}

export async function agencesDuCabinet(cabinetId: string): Promise<AgenceRow[]> {
  const db = await database();
  const { rows } = await db.query(
    `SELECT id, nom, cabinet_id, invitation_statut FROM agences WHERE cabinet_id = $1 ORDER BY nom`,
    [cabinetId],
  );
  return rows.map((r) => ({
    id: r.id,
    nom: r.nom,
    cabinetId: r.cabinet_id,
    invitationStatut: r.invitation_statut,
  }));
}

export async function dossiersVisiblesPour(acteur: ActeurDemo) {
  const db = await database();
  if (acteur.revoque) return [];
  if (acteur.role === "agence" && acteur.agenceId) {
    const { rows } = await db.query(
      `SELECT id, nom, statut, cabinet_id, agence_id, created_at, cabinet_destinataire
       FROM dossiers WHERE agence_id = $1 AND COALESCE(NULLIF(cabinet_id, ''), cabinet_destinataire) = $2 ORDER BY created_at DESC`,
      [acteur.agenceId, acteur.cabinetId],
    );
    return rows;
  }
  if (acteur.cabinetId && (acteur.role === "courtier" || acteur.role === "responsable" || acteur.role === "collaborateur")) {
    const { rows } = await db.query(
      `SELECT id, nom, statut, cabinet_id, agence_id, created_at, cabinet_destinataire,
              prix, apport, duree, taux, revenu, charges, revenu_retenu, bulletin_demo, type_fichier,
              complement, type_bien, situation, situation_coemprunteur, revenu_coemprunteur,
              debut_cdi::text, debut_cdi_co::text, pieces_requises, revenu_fiscal, revenu_fiscal_co,
              situation_familiale, nom_emprunteur, nom_coemprunteur, attribution_historique
       FROM dossiers
       WHERE COALESCE(NULLIF(cabinet_id, ''), cabinet_destinataire) = $1
       ORDER BY created_at DESC`,
      [acteur.cabinetId],
    );
    return rows;
  }
  // Client / défaut : aucun listing courtier.
  return [];
}

export async function agregatsCabinet(cabinetId: string) {
  const db = await database();
  const { rows: volumes } = await db.query(
    `SELECT statut, count(*)::int AS n FROM dossiers
     WHERE COALESCE(NULLIF(cabinet_id, ''), cabinet_destinataire) = $1
     GROUP BY statut ORDER BY statut`,
    [cabinetId],
  );
  const { rows: agences } = await db.query(
    `SELECT a.nom, count(d.id)::int AS n
     FROM agences a
     LEFT JOIN dossiers d ON d.agence_id = a.id
     WHERE a.cabinet_id = $1
     GROUP BY a.nom ORDER BY a.nom`,
    [cabinetId],
  );
  const { rows: relances } = await db.query(
    `SELECT r.statut, count(*)::int AS n
     FROM relances r
     JOIN dossiers d ON d.id = r.dossier_id
     WHERE COALESCE(NULLIF(d.cabinet_id, ''), d.cabinet_destinataire) = $1
     GROUP BY r.statut`,
    [cabinetId],
  );
  return {
    volumesParStatut: volumes.map((v) => ({ statut: v.statut, n: v.n })),
    contactsParAgence: agences.map((a) => ({ agence: a.nom, n: a.n })),
    relancesParStatut: relances.map((r) => ({ statut: r.statut, n: r.n })),
    // Pas de données pièces dans l’export agrégat (JACQ-50).
  };
}

export async function boiteCourtier(membreId: string) {
  const db = await database();
  const { rows } = await db.query(
    `SELECT id, membre_id, connectee, revoquee_le FROM boites_courtier WHERE membre_id::text = $1`,
    [membreId],
  );
  const b = rows[0];
  if (!b) return null;
  return {
    id: b.id,
    membreId: b.membre_id,
    connectee: b.connectee,
    revoqueeLe: b.revoquee_le ? new Date(b.revoquee_le).toISOString() : null,
  };
}

export async function rdvDuMembre(membreId: string) {
  const db = await database();
  const { rows } = await db.query(
    `SELECT id, dossier_id, membre_id, debut, titre
     FROM rdv_courtier WHERE membre_id::text = $1 ORDER BY debut`,
    [membreId],
  );
  return rows.map((r) => ({
    id: r.id,
    dossierId: r.dossier_id,
    membreId: r.membre_id,
    debut: new Date(r.debut).toISOString(),
    titre: r.titre,
  }));
}
