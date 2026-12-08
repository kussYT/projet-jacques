#!/usr/bin/env node
/**
 * Seed Lot 05 — cabinets / agences (JACQ-43…50). Données 100 % fictives.
 * Usage : node --env-file=.env.local scripts/seed-cabinets-agences.mjs
 */
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url || /amazonaws|supabase|neon|railway|render|vercel|digitalocean|azure|cloud/i.test(url)) {
  console.error("Refuse : DATABASE_URL locale/VPS manquante ou cloud publique.");
  process.exit(1);
}

const IDS = {
  nordLea: "a1111111-1111-4111-8111-1111111111a1",
  nordNoah: "a1111111-1111-4111-8111-1111111111a2",
  sudInes: "a2222222-2222-4222-8222-2222222222b1",
  publicSpontane: "a3333333-3333-4333-8333-3333333333c1",
  pieceLea: "b1111111-1111-4111-8111-1111111111b1",
  membreRespNord: "11111111-1111-4111-8111-111111111101",
  membreCourtierNord: "11111111-1111-4111-8111-111111111102",
  membreCollabRev: "11111111-1111-4111-8111-111111111103",
  membreCourtierSud: "22222222-2222-4222-8222-222222222201",
  boiteNord: "c1111111-1111-4111-8111-1111111111c1",
  boiteSud: "c2222222-2222-4222-8222-2222222222c2",
  rdvLea: "d1111111-1111-4111-8111-1111111111d1",
  relanceNoah: "e1111111-1111-4111-8111-1111111111e1",
  relanceOcrBloquee: "e1111111-1111-4111-8111-1111111111e2",
};

/** PDF minimal valide (démo — pas une pièce réelle). */
const PDF_MINI = Buffer.from(
  "%PDF-1.1\n1 0 obj<<>>endobj\n2 0 obj<< /Length 44 >>stream\nBT /F1 12 Tf 100 700 Td (Piece fictive Lea) Tj ET\nendstream\nendobj\n3 0 obj<< /Type /Page /Parent 4 0 R /Contents 2 0 R >>endobj\n4 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n5 0 obj<< /Type /Catalog /Pages 4 0 R >>endobj\nxref\n0 6\ntrailer<< /Size 6 /Root 5 0 R >>\nstartxref\n0\n%%EOF\n",
  "utf8",
);

const pool = new pg.Pool({ connectionString: url, connectionTimeoutMillis: 3000 });

async function ensureSchema(client) {
  // Déclenche le même schéma via une requête no-op : le seed crée les tables Lot 05 si absentes.
  await client.query(`
    CREATE TABLE IF NOT EXISTS cabinets (
      id text PRIMARY KEY, nom text NOT NULL, siege text, siret text, orias text,
      justification text, verifie_le timestamptz, revue_periodique_le timestamptz,
      cree_le timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS cabinet_membres (
      id uuid PRIMARY KEY, cabinet_id text NOT NULL REFERENCES cabinets(id) ON DELETE CASCADE,
      code text NOT NULL UNIQUE, nom text NOT NULL,
      role text NOT NULL CHECK (role IN ('responsable', 'courtier', 'collaborateur')),
      actif boolean NOT NULL DEFAULT true, revoque_le timestamptz,
      invitation_statut text NOT NULL DEFAULT 'active'
        CHECK (invitation_statut IN ('active', 'expiree', 'revoquee')),
      invitation_expire_le timestamptz
    );
    CREATE TABLE IF NOT EXISTS agences (
      id text PRIMARY KEY, nom text NOT NULL,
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
      type text NOT NULL, acteur_code text, acteur_role text, detail text,
      page integer CHECK (page IS NULL OR page > 0),
      note_sensible boolean NOT NULL DEFAULT false, date timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS relances (
      id uuid PRIMARY KEY, dossier_id uuid NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
      piece_manquante text NOT NULL, canal text NOT NULL CHECK (canal IN ('courriel', 'sms')),
      modele text NOT NULL,
      statut text NOT NULL DEFAULT 'planifiee'
        CHECK (statut IN ('planifiee', 'envoyee', 'arretee_reception', 'echec', 'bloquee')),
      motif_blocage text, cree_le timestamptz NOT NULL DEFAULT now(),
      envoyee_le timestamptz, arretee_le timestamptz
    );
    CREATE TABLE IF NOT EXISTS boites_courtier (
      id uuid PRIMARY KEY, membre_id uuid NOT NULL REFERENCES cabinet_membres(id) ON DELETE CASCADE,
      connectee boolean NOT NULL DEFAULT false, revoquee_le timestamptz, UNIQUE (membre_id)
    );
    CREATE TABLE IF NOT EXISTS rdv_courtier (
      id uuid PRIMARY KEY, dossier_id uuid NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
      membre_id uuid NOT NULL REFERENCES cabinet_membres(id) ON DELETE CASCADE,
      debut timestamptz NOT NULL, titre text NOT NULL
    );
    CREATE TABLE IF NOT EXISTS lots_documentaires (
      dossier_id uuid PRIMARY KEY REFERENCES dossiers(id) ON DELETE CASCADE,
      nom text NOT NULL, annee integer NOT NULL
    );
    CREATE TABLE IF NOT EXISTS fichiers_analyses (
      id uuid PRIMARY KEY,
      dossier_id uuid NOT NULL REFERENCES lots_documentaires(dossier_id) ON DELETE CASCADE,
      type text NOT NULL, nom text NOT NULL, media_type text NOT NULL,
      contenu bytea NOT NULL, pages jsonb NOT NULL
    );
  `);
}

async function upsertCabinet(client, row) {
  await client.query(
    `INSERT INTO cabinets (id, nom, siege, siret, orias, justification, verifie_le, revue_periodique_le)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (id) DO UPDATE SET
       nom = EXCLUDED.nom, siege = EXCLUDED.siege, siret = EXCLUDED.siret, orias = EXCLUDED.orias,
       justification = EXCLUDED.justification, verifie_le = EXCLUDED.verifie_le,
       revue_periodique_le = EXCLUDED.revue_periodique_le`,
    row,
  );
}

async function main() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await ensureSchema(client);

    await upsertCabinet(client, [
      "cabinet-fictif-nord", "Cabinet fictif Nord — démo",
      "12 rue des Lilas fictifs, 59000 Lille", "89900011100012", "ORIAS-FICTIF-59001",
      "Cabinet de démonstration Nord — aucun client réel.",
      new Date("2026-11-01T10:00:00Z"), new Date("2027-11-01T10:00:00Z"),
    ]);
    await upsertCabinet(client, [
      "cabinet-fictif-sud", "Cabinet fictif Sud — démo",
      "8 avenue du Soleil fictif, 13000 Marseille", "89900022200023", "ORIAS-FICTIF-13001",
      "Cabinet de démonstration Sud — aucun client réel.",
      new Date("2026-10-15T10:00:00Z"), new Date("2027-10-15T10:00:00Z"),
    ]);
    await upsertCabinet(client, [
      "cabinet-fictif-ouest", "Cabinet fictif Ouest — démo",
      "3 quai de la Loire fictive, 44000 Nantes", "89900033300034", "ORIAS-FICTIF-44001",
      "Cabinet de démonstration Ouest — aucun client réel.",
      null, null,
    ]);

    const membres = [
      [IDS.membreRespNord, "cabinet-fictif-nord", "resp-nord", "Alex Martin (fictif)", "responsable", true, null, "active", null],
      [IDS.membreCourtierNord, "cabinet-fictif-nord", "courtier-nord", "Camille Durand (fictif)", "courtier", true, null, "active", null],
      [IDS.membreCollabRev, "cabinet-fictif-nord", "collab-nord-revoque", "Sam Leroy (fictif, sorti)", "collaborateur", false, new Date("2026-12-01T09:00:00Z"), "revoquee", null],
      [IDS.membreCourtierSud, "cabinet-fictif-sud", "courtier-sud", "Jordan Petit (fictif)", "courtier", true, null, "active", null],
    ];
    for (const m of membres) {
      await client.query(
        `INSERT INTO cabinet_membres (id, cabinet_id, code, nom, role, actif, revoque_le, invitation_statut, invitation_expire_le)
         VALUES ($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (id) DO UPDATE SET
           actif = EXCLUDED.actif, revoque_le = EXCLUDED.revoque_le,
           invitation_statut = EXCLUDED.invitation_statut`,
        m,
      );
    }

    await client.query(
      `INSERT INTO agences (id, nom, cabinet_id, invitation_statut) VALUES
         ('orpi-a-fictif', 'Orpi A fictive', 'cabinet-fictif-nord', 'active'),
         ('orpi-b-fictif', 'Orpi B fictive', 'cabinet-fictif-nord', 'active'),
         ('orpi-expiree-fictive', 'Orpi invitation expirée (fictive)', 'cabinet-fictif-nord', 'expiree')
       ON CONFLICT (id) DO UPDATE SET invitation_statut = EXCLUDED.invitation_statut`,
    );

    async function upsertDossier(id, nom, cabinetId, agenceId, hist) {
      await client.query(
        `INSERT INTO dossiers (
           id, nom, prix, apport, duree, taux, revenu, charges, statut,
           type_bien, situation, situation_familiale, cabinet_destinataire, cabinet_id, agence_id,
           nom_emprunteur, attribution_historique, pieces_requises
         ) VALUES (
           $1::uuid, $2, 280000, 40000, 25, 3.45, 3200, 450, 'Déposé',
           'ancien', 'cdi', 'celibataire', $3, $3, $4, $5, $6::jsonb, ARRAY['identite']
         )
         ON CONFLICT (id) DO UPDATE SET
           nom = EXCLUDED.nom, cabinet_id = EXCLUDED.cabinet_id, agence_id = EXCLUDED.agence_id,
           cabinet_destinataire = EXCLUDED.cabinet_destinataire,
           attribution_historique = EXCLUDED.attribution_historique`,
        [id, nom, cabinetId, agenceId, nom.split("—")[0].trim(), JSON.stringify(hist)],
      );
    }

    await upsertDossier(
      IDS.nordLea,
      "Léa Petit — Orpi A (fictif)",
      "cabinet-fictif-nord",
      "orpi-a-fictif",
      [{ at: "2026-12-01T08:00:00.000Z", de: null, vers: "cabinet-fictif-nord", motif: "Lien agence Orpi A", acteur: "systeme" }],
    );
    await upsertDossier(
      IDS.nordNoah,
      "Noah Bernard — Orpi B (fictif)",
      "cabinet-fictif-nord",
      "orpi-b-fictif",
      [{ at: "2026-12-02T08:00:00.000Z", de: null, vers: "cabinet-fictif-nord", motif: "Lien agence Orpi B", acteur: "systeme" }],
    );
    await upsertDossier(
      IDS.sudInes,
      "Inès Moreau — Cabinet Sud (fictif)",
      "cabinet-fictif-sud",
      null,
      [{ at: "2026-12-03T08:00:00.000Z", de: null, vers: "cabinet-fictif-sud", motif: "Dépôt direct Sud", acteur: "client-demo" }],
    );
    await upsertDossier(
      IDS.publicSpontane,
      "Demande spontanée geo — réattribuée (fictif)",
      "cabinet-fictif-sud",
      null,
      [
        { at: "2026-12-04T09:00:00.000Z", de: null, vers: "cabinet-fictif-nord", motif: "Règle géo CP 59000", acteur: "systeme" },
        { at: "2026-12-04T11:00:00.000Z", de: "cabinet-fictif-nord", vers: "cabinet-fictif-sud", motif: "Réattribution conflit / regroupement démo", acteur: "resp-nord" },
      ],
    );

    // Pièce sur dossier Léa (pour tester refus agence + accès courtier).
    await client.query(
      `INSERT INTO lots_documentaires (dossier_id, nom, annee) VALUES ($1::uuid, 'Léa Petit', 2026)
       ON CONFLICT (dossier_id) DO UPDATE SET nom = EXCLUDED.nom`,
      [IDS.nordLea],
    );
    await client.query(
      `INSERT INTO fichiers_analyses (id, dossier_id, type, nom, media_type, contenu, pages, personne_role)
       VALUES ($1::uuid, $2::uuid, 'identite', 'cni-lea-fictive.pdf', 'application/pdf', $3, $4::jsonb, 'emprunteur')
       ON CONFLICT (id) DO UPDATE SET contenu = EXCLUDED.contenu`,
      [IDS.pieceLea, IDS.nordLea, PDF_MINI, JSON.stringify([{ page: 1, texte: "CNI fictive Léa Petit" }])],
    );
    await client.query(
      `UPDATE dossiers SET fichier = $2, type_fichier = 'application/pdf' WHERE id = $1::uuid`,
      [IDS.nordLea, PDF_MINI],
    );

    await client.query(`DELETE FROM dossier_journal WHERE dossier_id = ANY($1::uuid[])`, [[
      IDS.nordLea, IDS.nordNoah, IDS.sudInes, IDS.publicSpontane,
    ]]);

    const journal = [
      [IDS.nordLea, "depot", "client-demo", "client", "Dépôt initial fictif via Orpi A", null],
      [IDS.nordLea, "lecture", "courtier-nord", "courtier", "Ouverture dossier", null],
      [IDS.nordLea, "note_page", "courtier-nord", "courtier", "Page 1 — identité lisible (fictif)", 1],
      [IDS.nordLea, "rdv", "courtier-nord", "courtier", "RDV téléphonique démo planifié", null],
      [IDS.nordNoah, "depot", "client-demo", "client", "Dépôt via Orpi B", null],
      [IDS.nordNoah, "demande", "courtier-nord", "courtier", "Demande pièce identité manquante", null],
      [IDS.nordNoah, "relance", "systeme", "systeme", "Relance courriel pièce identité", null],
      [IDS.sudInes, "depot", "client-demo", "client", "Dépôt Cabinet Sud", null],
      [IDS.publicSpontane, "attribution", "systeme", "systeme", "Attribution géo initiale Nord", null],
      [IDS.publicSpontane, "attribution", "resp-nord", "responsable", "Réattribution vers Sud — ancien accès Nord retiré", null],
    ];
    for (const j of journal) {
      await client.query(
        `INSERT INTO dossier_journal (dossier_id, type, acteur_code, acteur_role, detail, page)
         VALUES ($1::uuid, $2, $3, $4, $5, $6)`,
        j,
      );
    }

    await client.query(`DELETE FROM relances WHERE dossier_id = ANY($1::uuid[])`, [[IDS.nordNoah, IDS.nordLea]]);
    await client.query(
      `INSERT INTO relances (id, dossier_id, piece_manquante, canal, modele, statut, motif_blocage, envoyee_le)
       VALUES ($1::uuid, $2::uuid, 'identite', 'courriel', 'piece_manquante_courriel', 'envoyee', NULL, now())`,
      [IDS.relanceNoah, IDS.nordNoah],
    );
    await client.query(
      `INSERT INTO relances (id, dossier_id, piece_manquante, canal, modele, statut, motif_blocage)
       VALUES ($1::uuid, $2::uuid, 'ocr_flou', 'sms', 'piece_manquante_sms', 'bloquee',
               'Incertitude OCR isolée — pas de relance automatique.')`,
      [IDS.relanceOcrBloquee, IDS.nordLea],
    );

    await client.query(
      `INSERT INTO boites_courtier (id, membre_id, connectee, revoquee_le) VALUES
         ($1::uuid, $2::uuid, true, NULL),
         ($3::uuid, $4::uuid, false, now())
       ON CONFLICT (membre_id) DO UPDATE SET connectee = EXCLUDED.connectee, revoquee_le = EXCLUDED.revoquee_le`,
      [IDS.boiteNord, IDS.membreCourtierNord, IDS.boiteSud, IDS.membreCourtierSud],
    );

    await client.query(`DELETE FROM rdv_courtier WHERE id = $1::uuid`, [IDS.rdvLea]);
    await client.query(
      `INSERT INTO rdv_courtier (id, dossier_id, membre_id, debut, titre)
       VALUES ($1::uuid, $2::uuid, $3::uuid, '2026-12-10T14:00:00+01:00', 'Point téléphone Léa Petit (fictif)')`,
      [IDS.rdvLea, IDS.nordLea, IDS.membreCourtierNord],
    );

    // Rattache les dossiers legacy (preuve / C) au cabinet destinataire ou Nord.
    await client.query(
      `UPDATE dossiers SET cabinet_id = COALESCE(cabinet_id, NULLIF(cabinet_destinataire, ''), 'cabinet-fictif-nord')
       WHERE cabinet_id IS NULL`,
    );

    await client.query("COMMIT");
    console.log(JSON.stringify({
      ok: true,
      dossiers: {
        lea_orpi_a: IDS.nordLea,
        noah_orpi_b: IDS.nordNoah,
        ines_sud: IDS.sudInes,
        spontanee_reattribuee: IDS.publicSpontane,
        piece_lea: IDS.pieceLea,
      },
      tip: "Choisir acteur via /demo-acteur puis /courtier, /cabinet, /agence",
    }, null, 2));
  } catch (e) {
    await client.query("ROLLBACK");
    console.error(e);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

main();
