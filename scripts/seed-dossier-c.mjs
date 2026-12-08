#!/usr/bin/env node
/**
 * Charge le jeu fictif « dossier C — crédits / simulation » (JACQ-35…42).
 * Usage local : node --env-file=.env.local scripts/seed-dossier-c.mjs
 * VPS (deploy-test) : node scripts/seed-dossier-c.mjs avec DATABASE_URL déjà sourcée.
 * Pas d’import .ts — exécutable Node nu (comme seed-preuve-clic.mjs).
 */
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fixtures = join(root, "fixtures", "dossier-c");
const url = process.env.DATABASE_URL;
if (!url || /amazonaws|supabase|neon|railway|render|vercel|digitalocean|azure|cloud/i.test(url)) {
  console.error("Refuse : DATABASE_URL locale/VPS manquante ou cloud publique.");
  process.exit(1);
}

const normaliser = (texte) => texte.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase();

function parseMontant(brut) {
  const n = Number(brut.replace(/\s|[,.](?=\d{3}\b)/g, "").replace(",", "."));
  if (!Number.isFinite(n)) return null;
  const centimes = Math.round(n * 100);
  return Number.isSafeInteger(centimes) ? centimes : null;
}

function parseDateFr(brut) {
  const m = brut.match(/^(\d{2})\/(\d{2})\/(20\d{2})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

function lireEcheancesReleve(texte, page) {
  const out = [];
  for (const ligne of texte.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const source = normaliser(ligne);
    const dateMatch = ligne.match(/(\d{2}\/\d{2}\/20\d{2})/);
    const montantMatch = ligne.match(/(-?\d{1,3}(?:[ \u00a0\u202f]\d{3})*|\d+)[,.]\d{2}/);
    const date = dateMatch ? parseDateFr(dateMatch[1]) : null;
    const brut = montantMatch ? parseMontant(montantMatch[0]) : null;
    const montantCentimes = brut == null ? null : Math.abs(brut);
    if (/\bECH(?:EANCE)?\s*PRET\b/.test(source) || /\bECH\s+PRET\b/.test(source)) {
      out.push({ date, montantCentimes, libelle: ligne, qualite: "ech_pret", page, fauxPositifPossible: false });
    } else if (/\bBPPF\b/.test(source)) {
      out.push({ date, montantCentimes, libelle: ligne, qualite: "bppf_a_valider", page, fauxPositifPossible: true });
    }
  }
  return out;
}

function lireCommissionsIntervention(texte, page) {
  const out = [];
  for (const ligne of texte.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const source = normaliser(ligne);
    if (!/\bCOMMISSION(?:S)?\s+D['’]?\s*INTERVENTION\b/.test(source)) continue;
    const dateMatch = ligne.match(/(\d{2}\/\d{2}\/20\d{2})/);
    const montantMatch = ligne.match(/(-?\d{1,3}(?:[ \u00a0\u202f]\d{3})*|\d+)[,.]\d{2}/);
    const brut = montantMatch ? parseMontant(montantMatch[0]) : null;
    out.push({
      date: dateMatch ? parseDateFr(dateMatch[1]) : null,
      montantCentimes: brut == null ? null : Math.abs(brut),
      libelle: ligne,
      variante: "commission_intervention",
      page,
    });
  }
  return out;
}

function proposerRattachement(echeance, prets) {
  if (echeance.montantCentimes == null || !prets.length) {
    return { pretId: null, alerte: "Aucun montant — rattachement manuel requis." };
  }
  const proches = prets.filter((p) => Math.abs(p.mensualiteCentimes - echeance.montantCentimes) <= 5000);
  const libelleN = normaliser(echeance.libelle);
  const parCode = prets.filter((p) => libelleN.includes(p.code.toUpperCase()));
  if (parCode.length === 1) return { pretId: parCode[0].id, alerte: null };
  if (parCode.length > 1) {
    return { pretId: null, alerte: `Ambiguïté codes ${parCode.map((p) => p.code).join(", ")} — pas de fusion.` };
  }
  if (proches.length === 1) return { pretId: proches[0].id, alerte: null };
  if (proches.length > 1) {
    return {
      pretId: null,
      alerte: `Mensualités proches (${proches.map((p) => p.code).join(", ")}) — ambiguïté, fusion refusée.`,
    };
  }
  return { pretId: null, alerte: "Aucun prêt candidat — rattachement manuel." };
}

function capturer(bloc, label) {
  const m = bloc.match(new RegExp(`^${label}\\s*:\\s*(.+)$`, "imu"));
  const v = m?.[1]?.trim() ?? null;
  if (!v || /^\[?\s*ILLISIBLE/i.test(v)) return null;
  return v;
}

function lireCompromis(texte, page) {
  const lignes = texte.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const bloc = lignes.join("\n");
  const defs = [
    ["bien", "BIEN"],
    ["adresse", "ADRESSE"],
    ["parcelle", "PARCELLE"],
    ["vendeurs", "VENDEURS?"],
    ["acheteurs", "ACHETEURS?"],
    ["notaire", "NOTAIRE"],
    ["annexes", "ANNEXES?"],
  ];
  return defs.map(([champ, label]) => {
    const ligneBrute = lignes.find((l) => new RegExp(`^${label}\\s*:`, "iu").test(l));
    const illisible = Boolean(ligneBrute && /illisibl/i.test(ligneBrute));
    const valeur = illisible ? null : capturer(bloc, label);
    return { champ, valeur, page: valeur || illisible ? page : null, citation: champ, illisible };
  });
}

function estimation(prix, apport, duree, taux, revenu, charges) {
  const tauxMensuel = taux / 1200;
  const mois = duree * 12;
  const facteur = tauxMensuel ? tauxMensuel / (1 - (1 + tauxMensuel) ** -mois) : 1 / mois;
  const facteurAvecAssurance = facteur + 0.003 / 12;
  const mensualite = Math.max(0, prix - apport) * facteurAvecAssurance;
  return {
    mensualite,
    endettement: revenu > 0 ? ((mensualite + charges) / revenu) * 100 : 0,
    reste: revenu - charges - mensualite,
    capacite: Math.max(0, revenu * 0.35 - charges) / facteurAvecAssurance,
  };
}

function calculerSimulation(h) {
  const besoinEmprunt = Math.max(0, h.prix + h.fraisAcquisition + h.fraisGarantie - h.apport);
  const base = estimation(h.apport + besoinEmprunt, h.apport, h.dureeAnnees, h.tauxHypothese, h.revenuMensuel, h.encoursMensuels);
  return {
    mensualite: base.mensualite,
    endettement: base.endettement,
    reste: base.reste,
    capacite: base.capacite,
    enveloppeTotale: h.prix + h.fraisAcquisition + h.fraisGarantie,
    besoinEmprunt,
  };
}

async function textePdf(buffer) {
  const doc = await getDocument({ data: new Uint8Array(buffer) }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    const texte = content.items.map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "")).join("");
    pages.push({ page: n, texte });
  }
  if (typeof doc.destroy === "function") await doc.destroy();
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
  CREATE TABLE IF NOT EXISTS prets_encours (
    id uuid PRIMARY KEY,
    dossier_id uuid NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
    code text NOT NULL,
    libelle text NOT NULL,
    creancier text NOT NULL,
    mensualite_centimes integer NOT NULL,
    capital_restant_centimes integer,
    reference_offre text,
    tableau_recu boolean NOT NULL DEFAULT false,
    fichier_tableau_id uuid,
    UNIQUE (dossier_id, code)
  );
  CREATE TABLE IF NOT EXISTS echeances_releve (
    id uuid PRIMARY KEY,
    dossier_id uuid NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
    pret_id uuid REFERENCES prets_encours(id) ON DELETE SET NULL,
    date date,
    montant_centimes integer,
    libelle text NOT NULL,
    qualite text NOT NULL,
    page integer NOT NULL,
    fichier_id uuid,
    statut text NOT NULL DEFAULT 'proposee',
    faux_positif_possible boolean NOT NULL DEFAULT false,
    alerte_ambiguite text
  );
  CREATE TABLE IF NOT EXISTS demandes_pieces_pret (
    id uuid PRIMARY KEY,
    dossier_id uuid NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
    pret_id uuid NOT NULL REFERENCES prets_encours(id) ON DELETE CASCADE,
    type_piece text NOT NULL,
    statut text NOT NULL DEFAULT 'ouverte',
    detail text,
    cree_le timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS commissions_intervention (
    id uuid PRIMARY KEY,
    dossier_id uuid NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
    date date,
    montant_centimes integer,
    libelle text NOT NULL,
    variante text NOT NULL,
    page integer NOT NULL,
    fichier_id uuid,
    decision_courtier text
  );
  CREATE TABLE IF NOT EXISTS compromis_champs (
    id uuid PRIMARY KEY,
    dossier_id uuid NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
    champ text NOT NULL,
    valeur text,
    page integer,
    citation text,
    illisible boolean NOT NULL DEFAULT false,
    fichier_id uuid,
    UNIQUE (dossier_id, champ)
  );
  CREATE TABLE IF NOT EXISTS simulations (
    id uuid PRIMARY KEY,
    dossier_id uuid NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
    numero integer NOT NULL,
    label text NOT NULL,
    hypotheses jsonb NOT NULL,
    resultat jsonb NOT NULL,
    auteur text NOT NULL DEFAULT 'courtier',
    cree_le timestamptz NOT NULL DEFAULT now(),
    UNIQUE (dossier_id, numero)
  );
`);

const id = randomUUID();
const encoursTotal = verite.prets.reduce((s, p) => s + p.mensualite_centimes, 0);
const client = await pool.connect();
const pretIds = {};
let releveFichierId = null;
let tableauAlphaId = null;
let compromisFichierId = null;

try {
  await client.query("BEGIN");
  await client.query(
    `INSERT INTO dossiers (
       id, nom, prix, apport, duree, taux, revenu, charges, bulletin_demo, statut,
       type_bien, situation, situation_coemprunteur, revenu_coemprunteur,
       situation_familiale, cabinet_destinataire, nom_emprunteur, nom_coemprunteur, created_at
     ) VALUES (
       $1, $2, 285000, 45000, 25, 3.45, 2430, $3, false, 'En cours de vérification',
       'ancien', 'cdi', 'cdi', 2200,
       'concubinage', 'cabinet-fictif-nord', $4, $5, '2026-02-10T10:00:00+01:00'
     )`,
    [id, verite.dossier, Math.round(encoursTotal / 100), verite.emprunteur, verite.coemprunteur],
  );
  await client.query(
    "INSERT INTO lots_documentaires (dossier_id, nom, annee) VALUES ($1,$2,$3)",
    [id, verite.emprunteur, 2026],
  );

  async function insererFichier(nom, type) {
    const contenu = await readFile(join(fixtures, nom));
    const hash = createHash("sha256").update(contenu).digest("hex");
    const pagesTexte = await textePdf(contenu);
    const pages = pagesTexte.map(({ page, texte }) => ({
      page,
      methode: "PDF",
      titulaire: verite.emprunteur,
      mois: null,
      netVerse: null,
      netAvantImpot: null,
      texteExtrait: texte.slice(0, 2000),
    }));
    const fichierId = randomUUID();
    await client.query(
      `INSERT INTO fichiers_analyses (id, dossier_id, type, nom, media_type, contenu, pages, personne_role, contenu_hash)
       VALUES ($1,$2,$3,$4,'application/pdf',$5,$6::jsonb,'emprunteur',$7)`,
      [fichierId, id, type, nom, contenu, JSON.stringify(pages), hash],
    );
    return { fichierId, pagesTexte };
  }

  const releve = await insererFichier(verite.releve, "releve");
  releveFichierId = releve.fichierId;
  const tableau = await insererFichier(verite.prets[0].tableau_fichier, "tableau");
  tableauAlphaId = tableau.fichierId;
  const compromis = await insererFichier(verite.compromis, "compromis");
  compromisFichierId = compromis.fichierId;

  for (const pret of verite.prets) {
    const pretId = randomUUID();
    pretIds[pret.code] = pretId;
    const tableauRecu = Boolean(pret.tableau_recu);
    await client.query(
      `INSERT INTO prets_encours (
         id, dossier_id, code, libelle, creancier, mensualite_centimes, capital_restant_centimes,
         reference_offre, tableau_recu, fichier_tableau_id
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        pretId, id, pret.code, pret.libelle, pret.creancier, pret.mensualite_centimes,
        pret.capital_restant_centimes, pret.reference_offre, tableauRecu,
        tableauRecu ? tableauAlphaId : null,
      ],
    );
    if (!tableauRecu) {
      await client.query(
        `INSERT INTO demandes_pieces_pret (id, dossier_id, pret_id, type_piece, statut, detail)
         VALUES ($1,$2,$3,'tableau_amortissement','ouverte',$4)`,
        [
          randomUUID(), id, pretId,
          `Demande ciblée tableau — prêt ${pret.code} (hyp. A4-a : envoi après clic courtier).`,
        ],
      );
    }
  }

  const pretsPourMatch = verite.prets.map((p) => ({
    id: pretIds[p.code],
    code: p.code,
    mensualiteCentimes: p.mensualite_centimes,
  }));

  for (const { page, texte } of releve.pagesTexte) {
    for (const ech of lireEcheancesReleve(texte, page)) {
      const prop = proposerRattachement(ech, pretsPourMatch);
      const statut = ech.fauxPositifPossible ? "proposee" : prop.pretId ? "retenue" : "proposee";
      await client.query(
        `INSERT INTO echeances_releve (
           id, dossier_id, pret_id, date, montant_centimes, libelle, qualite, page,
           fichier_id, statut, faux_positif_possible, alerte_ambiguite
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [
          randomUUID(), id, prop.pretId, ech.date, ech.montantCentimes, ech.libelle, ech.qualite,
          ech.page, releveFichierId, statut, ech.fauxPositifPossible, prop.alerte,
        ],
      );
    }
    for (const com of lireCommissionsIntervention(texte, page)) {
      await client.query(
        `INSERT INTO commissions_intervention (
           id, dossier_id, date, montant_centimes, libelle, variante, page, fichier_id
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [randomUUID(), id, com.date, com.montantCentimes, com.libelle, com.variante, com.page, releveFichierId],
      );
    }
  }

  for (const { page, texte } of compromis.pagesTexte) {
    for (const champ of lireCompromis(texte, page)) {
      await client.query(
        `INSERT INTO compromis_champs (id, dossier_id, champ, valeur, page, citation, illisible, fichier_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (dossier_id, champ) DO UPDATE SET
           valeur = EXCLUDED.valeur, page = EXCLUDED.page, citation = EXCLUDED.citation,
           illisible = EXCLUDED.illisible, fichier_id = EXCLUDED.fichier_id`,
        [randomUUID(), id, champ.champ, champ.valeur, champ.page, champ.citation, champ.illisible, compromisFichierId],
      );
    }
  }

  const baseH = {
    tauxHypothese: 3.45,
    dureeAnnees: 25,
    prix: 285000,
    apport: 45000,
    revenuMensuel: 4630,
    encoursMensuels: Math.round(encoursTotal / 100),
    fraisAcquisition: 18000,
    fraisGarantie: 3500,
    assuranceMensuelleIncluse: true,
    vue: "mensualite_capitale",
    noteHypotheses: "Hypothèses de démo Lot 04 — taux = hypothèse, pas une offre.",
  };
  const versions = [
    { numero: 1, label: "V1 — frais bas / taux 3,45 % (hypothèse)", h: baseH },
    {
      numero: 2,
      label: "V2 — frais hauts / taux 3,90 % (hypothèse)",
      h: { ...baseH, tauxHypothese: 3.9, fraisAcquisition: 22000, fraisGarantie: 4200 },
    },
  ];
  for (const v of versions) {
    await client.query(
      `INSERT INTO simulations (id, dossier_id, numero, label, hypotheses, resultat, auteur)
       VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,'seed')`,
      [randomUUID(), id, v.numero, v.label, JSON.stringify(v.h), JSON.stringify(calculerSimulation(v.h))],
    );
  }

  await client.query("COMMIT");
  console.log("dossier_id", id);
  console.log("releve_fichier_id", releveFichierId);
  console.log("tableau_alpha_fichier_id", tableauAlphaId);
  console.log("compromis_fichier_id", compromisFichierId);
  console.log("pret_alpha", pretIds["P-ALPHA-8841"]);
  console.log("pret_beta", pretIds["P-BETA-8842"]);
  console.log("ouvrir", `http://127.0.0.1:3000/courtier?dossier=${id}`);
  console.log(
    "echeance_direct",
    `http://127.0.0.1:3000/courtier?dossier=${id}&preuve=${releveFichierId}&page=1&focus=echeance`,
  );
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
