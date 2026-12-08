"use server";

import { randomUUID } from "node:crypto";
import { exigerAccesDemo } from "@/lib/acces-demo";
import { exigerDroitDossier } from "@/lib/acces-pieces";
import { revalidatePath } from "next/cache";
import { database } from "@/lib/db";
import { lotDocumentaire, revuesNet } from "@/lib/lots";
import { calculerRevenuRetenu } from "@/lib/revenu-retenu";
import { revenuFoyerPourSimulation } from "@/lib/revenu-simulation";
import { calculerSimulation, type HypothesesSimulation } from "@/lib/simulation";

const FRAIS_MAX = 100_000_000;

function borneFrais(n: number, label: string) {
  if (!Number.isFinite(n) || n < 0 || n > FRAIS_MAX || !Number.isInteger(n)) {
    throw new Error(`${label} invalide (entier €, 0…${FRAIS_MAX}).`);
  }
  return n;
}

/** Priorité par personne : fiscal → H-base → revenu_retenu (emp.) → déclaré. */
async function revenuMensuelPourSimulation(dossierId: string, dossier: {
  revenu: number;
  revenu_coemprunteur: number;
  revenu_retenu: number | null;
  revenu_fiscal: string | number | null;
  revenu_fiscal_co: string | number | null;
  nom_emprunteur: string | null;
  nom_coemprunteur: string | null;
  created_at: Date;
}): Promise<{ revenuMensuel: number; sourceRevenu: string }> {
  let retenuHbaseEmp: number | null = null;
  let retenuHbaseCo: number | null = null;

  const lot = await lotDocumentaire(dossierId);
  const revues = await revuesNet(dossierId);
  if (lot) {
    const referenceISO = new Intl.DateTimeFormat("en-CA", {
      year: "numeric", month: "2-digit", timeZone: "Europe/Paris",
    }).format(dossier.created_at);
    const nomEmprunteur = dossier.nom_emprunteur?.trim() || lot.nom;
    const nomCo = dossier.nom_coemprunteur?.trim() || null;
    const lignes = calculerRevenuRetenu({
      lot,
      nomEmprunteur,
      nomCoemprunteur: nomCo,
      revenuDeclare: Number(dossier.revenu),
      revenuDeclareCo: Number(dossier.revenu_coemprunteur),
      referenceISO: referenceISO.length === 7 ? `${referenceISO}-01` : referenceISO,
      revues,
    });
    const emp = lignes.find((l) => l.role === "emprunteur");
    const co = lignes.find((l) => l.role === "coemprunteur");
    if (emp?.retenuCentimes != null) retenuHbaseEmp = Math.round(emp.retenuCentimes / 100);
    if (co?.retenuCentimes != null) retenuHbaseCo = Math.round(co.retenuCentimes / 100);
  }

  const aCo = Boolean(dossier.nom_coemprunteur?.trim()) || Number(dossier.revenu_coemprunteur) > 0
    || dossier.revenu_fiscal_co != null;

  return revenuFoyerPourSimulation(
    {
      declare: Number(dossier.revenu),
      fiscal: dossier.revenu_fiscal != null ? Number(dossier.revenu_fiscal) : null,
      retenuHbase: retenuHbaseEmp,
      revenuRetenuColonne: dossier.revenu_retenu != null ? Number(dossier.revenu_retenu) : null,
    },
    aCo
      ? {
        declare: Number(dossier.revenu_coemprunteur),
        fiscal: dossier.revenu_fiscal_co != null ? Number(dossier.revenu_fiscal_co) : null,
        retenuHbase: retenuHbaseCo,
      }
      : null,
  );
}

export async function gererCredits(dossierId: string, form: FormData) {
  await exigerAccesDemo();
  if (!/^[\da-f-]{36}$/i.test(dossierId)) throw new Error("Dossier invalide.");
  if (!(await exigerDroitDossier(dossierId, "corriger"))) throw new Error("Dossier hors périmètre cabinet.");
  const action = String(form.get("action") ?? "");
  const db = await database();

  if (action === "ecarter-echeance") {
    const echeanceId = String(form.get("echeanceId") ?? "");
    if (!/^[\da-f-]{36}$/i.test(echeanceId)) throw new Error("Échéance invalide.");
    await db.query(
      `UPDATE echeances_releve SET statut = 'ecartee', pret_id = NULL, alerte_ambiguite = NULL
       WHERE id::text = $1 AND dossier_id::text = $2`,
      [echeanceId, dossierId],
    );
  } else if (action === "retenir-echeance") {
    const echeanceId = String(form.get("echeanceId") ?? "");
    const pretId = String(form.get("pretId") ?? "");
    if (!/^[\da-f-]{36}$/i.test(echeanceId) || !/^[\da-f-]{36}$/i.test(pretId)) {
      throw new Error("Rattachement invalide.");
    }
    const { rowCount } = await db.query(
      `UPDATE echeances_releve SET statut = 'retenue', pret_id = $3, alerte_ambiguite = NULL
       WHERE id::text = $1 AND dossier_id::text = $2
         AND EXISTS (SELECT 1 FROM prets_encours p WHERE p.id::text = $3 AND p.dossier_id::text = $2)`,
      [echeanceId, dossierId, pretId],
    );
    if (!rowCount) throw new Error("Impossible de rattacher (prêt inconnu).");
  } else if (action === "decision-commission") {
    const commissionId = String(form.get("commissionId") ?? "");
    const decision = String(form.get("decision") ?? "").trim().slice(0, 500);
    if (!/^[\da-f-]{36}$/i.test(commissionId) || !decision) throw new Error("Décision invalide.");
    await db.query(
      `UPDATE commissions_intervention SET decision_courtier = $3
       WHERE id::text = $1 AND dossier_id::text = $2`,
      [commissionId, dossierId, decision],
    );
  } else if (action === "nouvelle-simulation") {
    const taux = Number(form.get("tauxHypothese"));
    const fraisAcquisition = borneFrais(Number(form.get("fraisAcquisition")), "Frais d’acquisition");
    const fraisGarantie = borneFrais(Number(form.get("fraisGarantie")), "Frais de garantie");
    const duree = Number(form.get("dureeAnnees"));
    if (!Number.isFinite(taux) || !Number.isFinite(duree)) throw new Error("Hypothèses invalides.");
    if (taux < 0 || taux > 30 || duree < 1 || duree > 30 || !Number.isInteger(duree)) {
      throw new Error("Bornes hypothèses (taux 0–30 %, durée 1–30 ans entière).");
    }

    const client = await db.connect();
    try {
      await client.query("BEGIN");
      // Sérialise l’allocation de numéro de version (évite collision UNIQUE sous clics parallèles).
      const { rows: [dossier] } = await client.query(
        `SELECT prix, apport, revenu, revenu_coemprunteur, charges, revenu_retenu,
                revenu_fiscal, revenu_fiscal_co, nom_emprunteur, nom_coemprunteur, created_at
         FROM dossiers WHERE id::text = $1 FOR UPDATE`,
        [dossierId],
      );
      if (!dossier) throw new Error("Dossier introuvable.");
      const { rows: [max] } = await client.query(
        `SELECT COALESCE(MAX(numero), 0) AS n FROM simulations WHERE dossier_id::text = $1`,
        [dossierId],
      );
      const { revenuMensuel, sourceRevenu } = await revenuMensuelPourSimulation(dossierId, dossier);
      const hypotheses: HypothesesSimulation = {
        tauxHypothese: taux,
        dureeAnnees: duree,
        prix: dossier.prix,
        apport: dossier.apport,
        revenuMensuel,
        encoursMensuels: Number(dossier.charges),
        fraisAcquisition,
        fraisGarantie,
        assuranceMensuelleIncluse: true,
        vue: "mensualite_capitale",
        noteHypotheses:
          `Taux = hypothèse de calcul (pas une offre). Frais d’acquisition / garantie documentés. `
          + `Revenu mensuel simulation : ${sourceRevenu}.`,
      };
      const resultat = calculerSimulation(hypotheses);
      const numero = Number(max.n) + 1;
      await client.query(
        `INSERT INTO simulations (id, dossier_id, numero, label, hypotheses, resultat, auteur)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, 'courtier')`,
        [
          randomUUID(),
          dossierId,
          numero,
          `V${numero} — taux ${taux.toFixed(2)} % (hypothèse)`,
          JSON.stringify(hypotheses),
          JSON.stringify(resultat),
        ],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } else {
    throw new Error("Action inconnue.");
  }

  revalidatePath("/courtier");
  revalidatePath(`/client/suivi/${dossierId}`);
}
