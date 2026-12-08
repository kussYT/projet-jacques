"use server";

import { randomUUID } from "node:crypto";
import { exigerAccesDemo } from "@/lib/acces-demo";
import { proposerAttributionGeo } from "@/lib/attribution";
import { database } from "@/lib/db";
import { journaliser } from "@/lib/journal";
import { cabinetsDemo } from "@/lib/personnes";
import { redirect } from "next/navigation";

export async function creerDemandeSpontanee(form: FormData) {
  await exigerAccesDemo();
  const nom = String(form.get("nom") ?? "").trim().slice(0, 100) || "Demande spontanée fictive";
  const codePostal = String(form.get("codePostal") ?? "").trim();
  const cabinetChoisi = String(form.get("cabinetId") ?? "");
  const geo = proposerAttributionGeo(codePostal);
  const cabinetId = Object.hasOwn(cabinetsDemo, cabinetChoisi)
    ? cabinetChoisi
    : geo?.cabinetId ?? "cabinet-fictif-nord";

  const id = randomUUID();
  const hist = [{
    at: new Date().toISOString(),
    de: null as string | null,
    vers: cabinetId,
    motif: geo?.detail ?? `Choix cabinet ${cabinetId}`,
    acteur: "systeme",
  }];

  const db = await database();
  await db.query(
    `INSERT INTO dossiers (
       id, nom, prix, apport, duree, taux, revenu, charges, statut,
       type_bien, situation, situation_familiale, cabinet_destinataire, cabinet_id,
       nom_emprunteur, attribution_historique, pieces_requises
     ) VALUES (
       $1::uuid, $2, 250000, 30000, 25, 3.5, 2800, 200, 'Déposé',
       'ancien', 'salarie', 'celibataire', $3, $3, $2, $4::jsonb, ARRAY[]::text[]
     )`,
    [id, nom, cabinetId, JSON.stringify(hist)],
  );
  await journaliser({
    dossierId: id,
    type: "attribution",
    acteurCode: "systeme",
    acteurRole: "systeme",
    detail: hist[0].motif,
  });
  redirect(`/entree-public?cree=${encodeURIComponent(id)}&cp=${encodeURIComponent(codePostal)}`);
}
