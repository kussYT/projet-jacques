#!/usr/bin/env node
/**
 * Charge le jeu fictif « preuve au clic » en base locale.
 * Usage : node --env-file=.env.local scripts/seed-preuve-clic.mjs
 */
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fixtures = join(root, "fixtures", "preuve-clic");
const url = process.env.DATABASE_URL;
if (!url || /amazonaws|supabase|neon|railway|render|vercel|digitalocean|azure|cloud/i.test(url)) {
  console.error("Refuse : DATABASE_URL locale manquante ou non locale.");
  process.exit(1);
}

function lirePageSimple(texte, page) {
  const lignes = texte.split(/\r?\n/).map((l) => l.trim().replace(/\s+/g, " ")).join("\n");
  const source = lignes.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase();
  const salarie = lignes.match(/^Salari[eé]\s*:\s*(.+)$/imu)?.[1]?.trim() ?? null;
  const periode = [...source.matchAll(/PERIODE(?: DE PAIE)?\s*:?\s*(?:\d{2}\/)?(0[1-9]|1[0-2])\/(20\d{2})/g)]
    .map((m) => `${m[2]}-${m[1]}`);
  const montant = (libelle) => {
    const vals = [...source.matchAll(new RegExp(
      `^${libelle}[ \\t:]*[\\n]?[ \\t]*((?:\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+|\\d+)[,.]\\d{2})`,
      "gm",
    ))].map((m) => Number(m[1].replace(/\s|[,.]/g, "")));
    const u = [...new Set(vals)];
    return u.length === 1 ? u[0] : null;
  };
  return {
    page,
    methode: "PDF",
    titulaire: salarie,
    mois: [...new Set(periode)].length === 1 ? periode[0] : null,
    netVerse: montant("NET (?:A PAYER(?: AU SALARIE)?|VERSE|PAYE)"),
    netAvantImpot: montant("NET A PAYER AVANT (?:IMPOT(?: SUR LE REVENU)?|PAS)") ?? montant("NET AVANT IMPOT"),
    netImposable: montant("NET IMPOSABLE(?: MENSUEL)?"),
    cumulAnnuel: montant("CUMUL(?: ANNUEL)?(?: NET(?: IMPOSABLE)?)?"),
    revenusGlobaux: montant("REVENUS GLOBAUX"),
    revenuFiscalReference: montant("REVENU FISCAL DE REFERENCE"),
    anneeFiscale: [...source.matchAll(/^ANNEE (?:DES )?REVENUS[ :]*(20\d{2})$/gm)].map((m) => Number(m[1]))[0] ?? null,
  };
}

async function pagesPdf(buffer) {
  const doc = await getDocument({ data: new Uint8Array(buffer) }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    const texte = content.items.map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "")).join("");
    pages.push(lirePageSimple(texte, n));
  }
  if (typeof doc.destroy === "function") await doc.destroy();
  else if (typeof doc.cleanup === "function") doc.cleanup();
  return pages;
}

const verite = JSON.parse(await readFile(join(fixtures, "verite.json"), "utf8"));
const pool = new pg.Pool({ connectionString: url, connectionTimeoutMillis: 3000 });

await pool.query(`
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
    ADD COLUMN IF NOT EXISTS nom_coemprunteur text;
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
    ADD COLUMN IF NOT EXISTS contenu_hash text;
`);

const id = randomUUID();
let janvierFichierId = null;
const client = await pool.connect();
try {
  await client.query("BEGIN");
  await client.query(
    `INSERT INTO dossiers (
       id, nom, prix, apport, duree, taux, revenu, charges, bulletin_demo, statut,
       type_bien, situation, situation_coemprunteur, revenu_coemprunteur,
       situation_familiale, cabinet_destinataire, nom_emprunteur, nom_coemprunteur, created_at
     ) VALUES (
       $1, $2, 285000, 45000, 25, 3.45, 2430, 0, false, 'Déposé',
       'ancien', 'cdi', 'cdi', 2200,
       'concubinage', 'cabinet-fictif-nord', $3, $4, '2026-02-10T10:00:00+01:00'
     )`,
    [id, "Camille Martin & Jordan Leroy — Preuve au clic", verite.emprunteur, verite.coemprunteur],
  );
  await client.query(
    "INSERT INTO lots_documentaires (dossier_id, nom, annee) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING",
    [id, verite.emprunteur, 2026],
  );

  for (const meta of verite.fichiers) {
    const contenu = await readFile(join(fixtures, meta.fichier));
    const hash = createHash("sha256").update(contenu).digest("hex");
    const type = meta.fichier.startsWith("avis") ? "fiscal" : "bulletin";
    const pages = await pagesPdf(contenu);
    const fichierId = randomUUID();
    await client.query(
      `INSERT INTO fichiers_analyses (id, dossier_id, type, nom, media_type, contenu, pages, personne_role, contenu_hash)
       VALUES ($1,$2,$3,$4,'application/pdf',$5,$6::jsonb,$7,$8)`,
      [fichierId, id, type, meta.fichier, contenu, JSON.stringify(pages), meta.role, hash],
    );
    if (meta.fichier === verite.janvier_co.fichier) {
      janvierFichierId = fichierId;
      console.log("janvier_co_fichier_id", fichierId);
      console.log("janvier_co_page", pages[0]?.page ?? 1);
      console.log("janvier_co_mois", pages[0]?.mois);
      console.log("janvier_co_titulaire", pages[0]?.titulaire);
      console.log("janvier_co_net_imposable", pages[0]?.netImposable);
    }
  }
  await client.query("COMMIT");
  console.log("dossier_id", id);
  console.log("ouvrir", `http://127.0.0.1:3000/courtier?dossier=${id}`);
  if (janvierFichierId) {
    console.log(
      "janvier_direct",
      `http://127.0.0.1:3000/courtier?dossier=${id}&preuve=${janvierFichierId}&page=1&focus=coemprunteur:2026-01`,
    );
  }
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
