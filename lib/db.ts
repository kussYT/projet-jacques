import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 2000,
});

let schemaReady: Promise<unknown> | undefined;

export async function database() {
  if (process.env.EPURE_PUBLIC_DEMO === "true") throw new Error("Base interdite en démonstration publique.");
  schemaReady ??= pool.query(`
    CREATE TABLE IF NOT EXISTS invitations_projet (
      empreinte text PRIMARY KEY, cabinet text NOT NULL, auteur text NOT NULL,
      expiration timestamptz NOT NULL, utilisee timestamptz
    );
    CREATE TABLE IF NOT EXISTS dossiers (
      id uuid PRIMARY KEY,
      created_at timestamptz NOT NULL DEFAULT now(),
      nom text NOT NULL,
      prix integer NOT NULL,
      apport integer NOT NULL,
      duree integer NOT NULL,
      taux numeric NOT NULL,
      revenu integer NOT NULL,
      charges integer NOT NULL,
      revenu_retenu integer,
      fichier bytea,
      type_fichier text,
      bulletin_demo boolean NOT NULL DEFAULT false,
      statut text NOT NULL DEFAULT 'Déposé',
      complement text
    );

    ALTER TABLE dossiers
      ALTER COLUMN taux DROP NOT NULL,
      ADD COLUMN IF NOT EXISTS suivi_hash text,
      ADD COLUMN IF NOT EXISTS type_bien text,
      ADD COLUMN IF NOT EXISTS situation text,
      ADD COLUMN IF NOT EXISTS situation_coemprunteur text,
      ADD COLUMN IF NOT EXISTS revenu_coemprunteur integer NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS debut_cdi date,
      ADD COLUMN IF NOT EXISTS debut_cdi_co date,
      ADD COLUMN IF NOT EXISTS pieces_requises text[] NOT NULL DEFAULT '{}',
      ADD COLUMN IF NOT EXISTS revenu_fiscal numeric(12,2),
      ADD COLUMN IF NOT EXISTS revenu_fiscal_co numeric(12,2),
      ADD COLUMN IF NOT EXISTS situation_familiale text,
      ADD COLUMN IF NOT EXISTS cabinet_destinataire text,
      ADD COLUMN IF NOT EXISTS nom_emprunteur text,
      ADD COLUMN IF NOT EXISTS nom_coemprunteur text,
      ADD COLUMN IF NOT EXISTS brouillon jsonb;

    CREATE TABLE IF NOT EXISTS dossier_evenements (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      dossier_id uuid NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
      type text NOT NULL,
      date timestamptz NOT NULL DEFAULT now(),
      detail text
    );

    CREATE UNIQUE INDEX IF NOT EXISTS dossier_premiere_consultation
      ON dossier_evenements (dossier_id) WHERE type = 'consultation';

    CREATE TABLE IF NOT EXISTS justificatifs (
      dossier_id uuid NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
      categorie text NOT NULL,
      nom text NOT NULL,
      media_type text NOT NULL,
      contenu bytea NOT NULL,
      PRIMARY KEY (dossier_id, categorie)
    );

    CREATE TABLE IF NOT EXISTS lots_documentaires (
      dossier_id uuid PRIMARY KEY REFERENCES dossiers(id) ON DELETE CASCADE,
      nom text NOT NULL,
      annee integer NOT NULL
    );

    CREATE TABLE IF NOT EXISTS fichiers_analyses (
      id uuid PRIMARY KEY,
      dossier_id uuid NOT NULL REFERENCES lots_documentaires(dossier_id) ON DELETE CASCADE,
      type text NOT NULL,
      nom text NOT NULL,
      media_type text NOT NULL,
      contenu bytea NOT NULL,
      pages jsonb NOT NULL
    );

    ALTER TABLE fichiers_analyses
      ADD COLUMN IF NOT EXISTS personne_role text NOT NULL DEFAULT 'emprunteur',
      ADD COLUMN IF NOT EXISTS contenu_hash text,
      ADD COLUMN IF NOT EXISTS statut_lecture text NOT NULL DEFAULT 'lisible',
      ADD COLUMN IF NOT EXISTS detail_lecture text,
      ADD COLUMN IF NOT EXISTS contenu_lecture bytea,
      ADD COLUMN IF NOT EXISTS media_type_lecture text;

    CREATE TABLE IF NOT EXISTS revues_net (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      fichier_id uuid NOT NULL REFERENCES fichiers_analyses(id) ON DELETE CASCADE,
      page integer NOT NULL CHECK (page > 0),
      decision text NOT NULL CHECK (decision IN ('confirmer', 'corriger', 'illisible')),
      proposition jsonb,
      modele text,
      montant_centimes integer CHECK (montant_centimes >= 0),
      citation text,
      cree_le timestamptz NOT NULL DEFAULT now(),
      verdict_relecture text,
      modele_relecture text,
      moment_relecture timestamptz
    );

    CREATE INDEX IF NOT EXISTS revues_net_fichier_page ON revues_net(fichier_id, page, id DESC);

    ALTER TABLE justificatifs
      ADD COLUMN IF NOT EXISTS motif_identite text,
      ADD COLUMN IF NOT EXISTS verifiee_le timestamptz,
      ADD COLUMN IF NOT EXISTS revision_identite uuid,
      ADD COLUMN IF NOT EXISTS personne_role text NOT NULL DEFAULT 'emprunteur',
      ADD COLUMN IF NOT EXISTS motif_lisibilite text,
      ADD COLUMN IF NOT EXISTS contenu_hash text,
      ADD COLUMN IF NOT EXISTS statut_lecture text NOT NULL DEFAULT 'lisible',
      ADD COLUMN IF NOT EXISTS detail_lecture text;

    ALTER TABLE revues_net
      ADD COLUMN IF NOT EXISTS auteur text NOT NULL DEFAULT 'courtier';

    CREATE TABLE IF NOT EXISTS prets_encours (
      id uuid PRIMARY KEY,
      dossier_id uuid NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
      code text NOT NULL,
      libelle text NOT NULL,
      creancier text NOT NULL,
      mensualite_centimes integer NOT NULL CHECK (mensualite_centimes >= 0),
      capital_restant_centimes integer CHECK (capital_restant_centimes IS NULL OR capital_restant_centimes >= 0),
      reference_offre text,
      tableau_recu boolean NOT NULL DEFAULT false,
      fichier_tableau_id uuid REFERENCES fichiers_analyses(id) ON DELETE SET NULL,
      UNIQUE (dossier_id, code)
    );

    CREATE TABLE IF NOT EXISTS echeances_releve (
      id uuid PRIMARY KEY,
      dossier_id uuid NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
      pret_id uuid REFERENCES prets_encours(id) ON DELETE SET NULL,
      date date,
      montant_centimes integer CHECK (montant_centimes IS NULL OR montant_centimes >= 0),
      libelle text NOT NULL,
      qualite text NOT NULL,
      page integer NOT NULL CHECK (page > 0),
      fichier_id uuid REFERENCES fichiers_analyses(id) ON DELETE SET NULL,
      statut text NOT NULL DEFAULT 'proposee'
        CHECK (statut IN ('proposee', 'retenue', 'ecartee')),
      faux_positif_possible boolean NOT NULL DEFAULT false,
      alerte_ambiguite text
    );

    CREATE INDEX IF NOT EXISTS echeances_releve_dossier ON echeances_releve(dossier_id);

    CREATE TABLE IF NOT EXISTS demandes_pieces_pret (
      id uuid PRIMARY KEY,
      dossier_id uuid NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
      pret_id uuid NOT NULL REFERENCES prets_encours(id) ON DELETE CASCADE,
      type_piece text NOT NULL CHECK (type_piece IN ('tableau_amortissement', 'offre_pret')),
      statut text NOT NULL DEFAULT 'ouverte'
        CHECK (statut IN ('ouverte', 'recue', 'fermee')),
      detail text,
      cree_le timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS commissions_intervention (
      id uuid PRIMARY KEY,
      dossier_id uuid NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
      date date,
      montant_centimes integer CHECK (montant_centimes IS NULL OR montant_centimes >= 0),
      libelle text NOT NULL,
      variante text NOT NULL,
      page integer NOT NULL CHECK (page > 0),
      fichier_id uuid REFERENCES fichiers_analyses(id) ON DELETE SET NULL,
      decision_courtier text
    );

    CREATE TABLE IF NOT EXISTS compromis_champs (
      id uuid PRIMARY KEY,
      dossier_id uuid NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
      champ text NOT NULL,
      valeur text,
      page integer CHECK (page IS NULL OR page > 0),
      citation text,
      illisible boolean NOT NULL DEFAULT false,
      fichier_id uuid REFERENCES fichiers_analyses(id) ON DELETE SET NULL,
      UNIQUE (dossier_id, champ)
    );

    CREATE TABLE IF NOT EXISTS simulations (
      id uuid PRIMARY KEY,
      dossier_id uuid NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
      numero integer NOT NULL CHECK (numero > 0),
      label text NOT NULL,
      hypotheses jsonb NOT NULL,
      resultat jsonb NOT NULL,
      auteur text NOT NULL DEFAULT 'courtier',
      cree_le timestamptz NOT NULL DEFAULT now(),
      UNIQUE (dossier_id, numero)
    );

    -- Lot 05 — cabinets / agences (JACQ-43…50)
    CREATE TABLE IF NOT EXISTS cabinets (
      id text PRIMARY KEY,
      nom text NOT NULL,
      siege text,
      siret text,
      orias text,
      justification text,
      verifie_le timestamptz,
      revue_periodique_le timestamptz,
      cree_le timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS cabinet_membres (
      id uuid PRIMARY KEY,
      cabinet_id text NOT NULL REFERENCES cabinets(id) ON DELETE CASCADE,
      code text NOT NULL UNIQUE,
      nom text NOT NULL,
      role text NOT NULL CHECK (role IN ('responsable', 'courtier', 'collaborateur')),
      actif boolean NOT NULL DEFAULT true,
      revoque_le timestamptz,
      invitation_statut text NOT NULL DEFAULT 'active'
        CHECK (invitation_statut IN ('active', 'expiree', 'revoquee')),
      invitation_expire_le timestamptz
    );

    CREATE TABLE IF NOT EXISTS agences (
      id text PRIMARY KEY,
      nom text NOT NULL,
      cabinet_id text NOT NULL REFERENCES cabinets(id) ON DELETE CASCADE,
      invitation_statut text NOT NULL DEFAULT 'active'
        CHECK (invitation_statut IN ('active', 'expiree', 'revoquee'))
    );

    ALTER TABLE dossiers
      ADD COLUMN IF NOT EXISTS cabinet_id text,
      ADD COLUMN IF NOT EXISTS agence_id text,
      ADD COLUMN IF NOT EXISTS attribution_historique jsonb NOT NULL DEFAULT '[]'::jsonb;

    CREATE TABLE IF NOT EXISTS dossier_journal (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      dossier_id uuid NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
      type text NOT NULL,
      acteur_code text,
      acteur_role text,
      detail text,
      page integer CHECK (page IS NULL OR page > 0),
      note_sensible boolean NOT NULL DEFAULT false,
      date timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS dossier_journal_dossier ON dossier_journal(dossier_id, date);

    CREATE TABLE IF NOT EXISTS relances (
      id uuid PRIMARY KEY,
      dossier_id uuid NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
      piece_manquante text NOT NULL,
      canal text NOT NULL CHECK (canal IN ('courriel', 'sms')),
      modele text NOT NULL,
      statut text NOT NULL DEFAULT 'planifiee'
        CHECK (statut IN ('planifiee', 'envoyee', 'arretee_reception', 'echec', 'bloquee')),
      motif_blocage text,
      cree_le timestamptz NOT NULL DEFAULT now(),
      envoyee_le timestamptz,
      arretee_le timestamptz
    );

    CREATE INDEX IF NOT EXISTS relances_dossier ON relances(dossier_id);

    CREATE TABLE IF NOT EXISTS boites_courtier (
      id uuid PRIMARY KEY,
      membre_id uuid NOT NULL REFERENCES cabinet_membres(id) ON DELETE CASCADE,
      connectee boolean NOT NULL DEFAULT false,
      revoquee_le timestamptz,
      UNIQUE (membre_id)
    );

    CREATE TABLE IF NOT EXISTS rdv_courtier (
      id uuid PRIMARY KEY,
      dossier_id uuid NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
      membre_id uuid NOT NULL REFERENCES cabinet_membres(id) ON DELETE CASCADE,
      debut timestamptz NOT NULL,
      titre text NOT NULL
    );
  `).catch((error) => {
    schemaReady = undefined;
    throw error;
  });
  await schemaReady;
  return pool;
}
