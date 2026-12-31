"use server";

import { exigerAccesDemo } from "@/lib/acces-demo";
import { lireActeurDemo } from "@/lib/acteur-demo";
import { exigerDroitDossier } from "@/lib/acces-pieces";
import { peut } from "@/lib/cabinets";
import { journaliser } from "@/lib/journal";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { database } from "@/lib/db";
import { estFaceIdentite } from "@/lib/identite";
import { bulletinDemo } from "@/lib/estimation";

export async function ouvrirDossier(id: string) {
  await exigerAccesDemo();
  const acteur = await lireActeurDemo();
  if (!(await exigerDroitDossier(id, "lire_dossier"))) {
    redirect("/demo-acteur");
  }
  const db = await database();
  const { rows } = await db.query(
    `SELECT id, cabinet_id, cabinet_destinataire, agence_id FROM dossiers WHERE id::text = $1`,
    [id],
  );
  const d = rows[0];
  if (!d) redirect("/courtier");
  const cabinetId = d.cabinet_id || d.cabinet_destinataire;
  // Legacy sans cabinet : visible ; sinon même cabinet requis.
  if (cabinetId && !peut(acteur, "lire_dossier", { cabinetId, agenceId: d.agence_id })) {
    redirect("/courtier");
  }
  await db.query(
    `INSERT INTO dossier_evenements(dossier_id, type)
     SELECT id, 'consultation' FROM dossiers WHERE id::text = $1
     ON CONFLICT DO NOTHING`, [id],
  );
  await journaliser({
    dossierId: id,
    type: "lecture",
    acteurCode: acteur.code,
    acteurRole: acteur.role,
    detail: "Consultation courtier",
  }).catch(() => undefined);
  revalidatePath(`/client/suivi/${id}`);
  redirect(`/courtier?dossier=${encodeURIComponent(id)}`);
}

export async function examiner(id: string, form: FormData) {
  await exigerAccesDemo();
  if (!(await exigerDroitDossier(id, "corriger"))) return;
  const action = form.get("action");
  const db = await database();
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const { rows: [dossier] } = await client.query(
      "SELECT statut, pieces_requises, revenu_fiscal, revenu_fiscal_co FROM dossiers WHERE id = $1 FOR UPDATE", [id],
    );
    if (!dossier || dossier.statut === "Pré-étude validée") {
      await client.query("ROLLBACK");
      return;
    }

    if (action === "retenir" && !dossier.pieces_requises.includes("fiscal")) {
      const source = form.get("source");
      if (source === "declared") {
        await client.query("UPDATE dossiers SET revenu_retenu = revenu WHERE id = $1", [id]);
      } else if (source === "bulletin") {
        await client.query("UPDATE dossiers SET revenu_retenu = $2 WHERE id = $1 AND bulletin_demo", [id, bulletinDemo.revenu]);
      } else if (source === "correction") {
        const revenu = Number(form.get("revenu"));
        if (!Number.isInteger(revenu) || revenu < 1 || revenu > 100000000) throw new Error("Revenu invalide.");
        await client.query("UPDATE dossiers SET revenu_retenu = $2 WHERE id = $1", [id, revenu]);
      }
    } else if (action === "fiscal" || action === "fiscal_co") {
      const brut = String(form.get("revenuFiscal") ?? "").trim();
      const revenu = Number(brut);
      const { rowCount } = await client.query(
        "SELECT 1 FROM justificatifs WHERE dossier_id = $1 AND categorie = $2", [id, action],
      );
      if (!dossier.pieces_requises.includes(action) || !rowCount || !/^\d{1,9}(\.\d{1,2})?$/.test(brut) || revenu > 100000000) {
        throw new Error("Vérifiez la pièce et le montant fiscal mensuel.");
      }
      const colonne = action === "fiscal" ? "revenu_fiscal" : "revenu_fiscal_co";
      await client.query(`UPDATE dossiers SET ${colonne} = $2 WHERE id = $1`, [id, revenu]);
    } else if (action === "verifier-identite" || action === "renvoyer-identite") {
      const categorie = String(form.get("categorie") ?? "");
      const revision = String(form.get("revision") ?? "");
      if (!estFaceIdentite(categorie) || !/^[0-9a-f-]{36}$/i.test(revision)) throw new Error("Face invalide.");
      const motif = String(form.get("motif") ?? "").trim();
      if (action === "renvoyer-identite" && (!motif || motif.length > 500)) throw new Error("Indiquez le motif.");
      const { rowCount } = action === "verifier-identite"
        ? await client.query(
          "UPDATE justificatifs SET verifiee_le = now(), motif_identite = NULL WHERE dossier_id = $1 AND categorie = $2 AND revision_identite::text = $3 AND verifiee_le IS NULL",
          [id, categorie, revision],
        )
        : await client.query(
          "UPDATE justificatifs SET verifiee_le = NULL, motif_identite = $4 WHERE dossier_id = $1 AND categorie = $2 AND revision_identite::text = $3",
          [id, categorie, revision, motif],
        );
      if (rowCount && action === "renvoyer-identite") {
        await client.query("INSERT INTO dossier_evenements(dossier_id, type, detail) VALUES ($1, 'identite_a_renvoyer', $2)", [id, motif]);
      }
    } else if (action === "examen" && ["Déposé", "Complément reçu"].includes(dossier.statut)) {
      await client.query("UPDATE dossiers SET statut = 'En cours de vérification', complement = NULL WHERE id = $1", [id]);
      await client.query("INSERT INTO dossier_evenements(dossier_id, type) VALUES ($1, 'examen')", [id]);
    } else if (action === "complement") {
      const message = String(form.get("complement") ?? "").trim();
      if (!message || message.length > 500) throw new Error("Message invalide.");
      await client.query("UPDATE dossiers SET statut = 'Complément demandé', complement = $2 WHERE id = $1", [id, message]);
      await client.query("INSERT INTO dossier_evenements(dossier_id, type, detail) VALUES ($1, 'demande', $2)", [id, message]);
    } else if (action === "valider") {
      const reserves=await client.query("SELECT 1 FROM justificatifs WHERE dossier_id=$1 AND motif_lisibilite IS NOT NULL LIMIT 1",[id]);
      if(reserves.rowCount && form.get("revuePieces")!=="on") throw new Error("Contrôler les pièces signalées avant validation.");
      const { rowCount } = await client.query(
        `SELECT 1 FROM unnest($2::text[]) AS requis(categorie) WHERE NOT EXISTS (
           SELECT 1 FROM justificatifs j WHERE j.dossier_id = $1 AND j.categorie = requis.categorie
         )`, [id, dossier.pieces_requises],
      );
      if (rowCount || dossier.statut === "Complément demandé"
        || (dossier.pieces_requises.includes("fiscal") && dossier.revenu_fiscal === null)
        || (dossier.pieces_requises.includes("fiscal_co") && dossier.revenu_fiscal_co === null)) {
        throw new Error("Le dossier attend des pièces ou des revenus fiscaux.");
      }
      await client.query("UPDATE dossiers SET statut = 'Pré-étude validée', complement = NULL WHERE id = $1", [id]);
      await client.query("INSERT INTO dossier_evenements(dossier_id, type) VALUES ($1, 'validation')", [id]);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  revalidatePath("/courtier");
  revalidatePath(`/client/suivi/${id}`);
}
