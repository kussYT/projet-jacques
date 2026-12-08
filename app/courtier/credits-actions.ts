"use server";

import { randomUUID } from "node:crypto";
import { exigerAccesDemo } from "@/lib/acces-demo";
import { revalidatePath } from "next/cache";
import { database } from "@/lib/db";
import { calculerSimulation, type HypothesesSimulation } from "@/lib/simulation";

export async function gererCredits(dossierId: string, form: FormData) {
  await exigerAccesDemo();
  if (!/^[\da-f-]{36}$/i.test(dossierId)) throw new Error("Dossier invalide.");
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
    const fraisAcquisition = Number(form.get("fraisAcquisition"));
    const fraisGarantie = Number(form.get("fraisGarantie"));
    const duree = Number(form.get("dureeAnnees"));
    if (![taux, fraisAcquisition, fraisGarantie, duree].every((n) => Number.isFinite(n))) {
      throw new Error("Hypothèses invalides.");
    }
    if (taux < 0 || taux > 30 || duree < 1 || duree > 30) throw new Error("Bornes hypothèses.");
    const { rows: [dossier] } = await db.query(
      `SELECT prix, apport, revenu, revenu_coemprunteur, charges FROM dossiers WHERE id::text = $1`,
      [dossierId],
    );
    if (!dossier) throw new Error("Dossier introuvable.");
    const { rows: [max] } = await db.query(
      `SELECT COALESCE(MAX(numero), 0) AS n FROM simulations WHERE dossier_id::text = $1`,
      [dossierId],
    );
    const hypotheses: HypothesesSimulation = {
      tauxHypothese: taux,
      dureeAnnees: duree,
      prix: dossier.prix,
      apport: dossier.apport,
      revenuMensuel: Number(dossier.revenu) + Number(dossier.revenu_coemprunteur),
      encoursMensuels: Number(dossier.charges),
      fraisAcquisition,
      fraisGarantie,
      assuranceMensuelleIncluse: true,
      vue: "mensualite_capitale",
      noteHypotheses:
        "Taux = hypothèse de calcul (pas une offre). Frais d’acquisition / garantie documentés pour comparaison.",
    };
    const resultat = calculerSimulation(hypotheses);
    const numero = Number(max.n) + 1;
    await db.query(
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
  } else {
    throw new Error("Action inconnue.");
  }

  revalidatePath("/courtier");
  revalidatePath(`/client/suivi/${dossierId}`);
}
