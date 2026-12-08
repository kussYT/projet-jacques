"use server";

import { exigerAccesDemo } from "@/lib/acces-demo";

import { randomUUID } from "node:crypto";
import { database } from "@/lib/db";
import { biens, dateParis, pieceCDI, situations, tailleDossier } from "@/lib/dossier";
import { cabinetsDemo, situationsFamiliales, type RolePersonne } from "@/lib/personnes";
import {
  groupesJustificatifs,
  type CompteChecklist,
  type CreditChecklist,
} from "@/lib/checklist-pieces";

import { lirePiece } from "@/lib/pieces";

function comptesDepuisForm(form: FormData, avecCo: boolean, nomEmp: string, nomCo: string | null): CompteChecklist[] {
  const comptes: CompteChecklist[] = [{
    id: "compte_emp_1",
    libelle: `Compte personnel · ${nomEmp}`,
    type: "personnel",
    role: "emprunteur",
  }];
  if (avecCo) {
    comptes.push({
      id: "compte_co_1",
      libelle: `Compte personnel · ${nomCo || "Co-emprunteur"}`,
      type: "personnel",
      role: "coemprunteur",
    });
    if (form.get("compteJoint") === "on") {
      comptes.push({
        id: "compte_joint_1",
        libelle: "Compte joint",
        type: "joint",
      });
    }
  }
  return comptes;
}

function creditsDepuisForm(form: FormData): CreditChecklist[] {
  const nb = Math.max(0, Math.min(5, Number(form.get("nbCredits") ?? 0) || 0));
  return Array.from({ length: nb }, (_, i) => ({
    id: `pret_${i + 1}`,
    libelle: `Crédit ${i + 1}`,
  }));
}

export async function deposer(form: FormData) {
  await exigerAccesDemo();
  if (form.get("confirmation") !== "on") return { erreur: "Confirme que le dossier est fictif." };
  const nom = String(form.get("nom") ?? "").trim();
  const nomEmprunteur = String(form.get("nomEmprunteur") ?? "").trim();
  const typeBien = String(form.get("typeBien") ?? "");
  const situation = String(form.get("situation") ?? "");
  const situationFamiliale = String(form.get("situationFamiliale") ?? "");
  const cabinetDestinataire = String(form.get("cabinetDestinataire") ?? "");
  const avecCoemprunteur = form.get("coemprunteur") === "on";
  const nomCoemprunteur = avecCoemprunteur ? String(form.get("nomCoemprunteur") ?? "").trim() : null;
  const situationCoemprunteur = avecCoemprunteur ? String(form.get("situationCoemprunteur") ?? "") : null;
  const revenuCoemprunteur = avecCoemprunteur ? Number(form.get("revenuCoemprunteur")) : 0;
  const valeurs = ["prix", "apport", "duree", "taux", "revenu", "charges"].map((champ) =>
    String(form.get(champ) ?? "").trim(),
  );
  const [prix, apport, duree, taux, revenu, charges] = valeurs.map(Number);
  if (!nom || nom.length > 100 || !nomEmprunteur || nomEmprunteur.length > 100 || valeurs.some((valeur) => !valeur)
    || [prix, apport, duree, revenu, charges, revenuCoemprunteur].some((valeur) => !Number.isInteger(valeur) || valeur < 0 || valeur > 100000000)
    || prix < 1 || apport > prix || duree < 1 || duree > 30 || revenu + revenuCoemprunteur < 1
    || !Number.isFinite(taux) || taux < 0 || taux > 30
    || !Object.hasOwn(biens, typeBien) || !Object.hasOwn(situations, situation)
    || !Object.hasOwn(situationsFamiliales, situationFamiliale)
    || !Object.hasOwn(cabinetsDemo, cabinetDestinataire)
    || (avecCoemprunteur && (!situationCoemprunteur || !Object.hasOwn(situations, situationCoemprunteur)
      || !nomCoemprunteur || nomCoemprunteur.length > 100
      || !String(form.get("revenuCoemprunteur") ?? "").trim()))) {
    return { erreur: "Vérifie les informations du projet et les revenus déclarés." };
  }

  const reference = dateParis();
  const debut = situation === "cdi" ? String(form.get("debutCDI") ?? "") : null;
  const debutCo = situationCoemprunteur === "cdi" ? String(form.get("debutCDICo") ?? "") : null;
  const piece = debut && pieceCDI(debut, false, reference);
  const pieceCo = debutCo && pieceCDI(debutCo, true, reference);
  if ((situation === "cdi" && !piece) || (situationCoemprunteur === "cdi" && !pieceCo)) {
    return { erreur: "Renseigne une date valide pour chaque début de CDI." };
  }

  const entrees = [
    { role: "emprunteur" as const, situation, debutCdi: debut, nom: nomEmprunteur },
    ...(avecCoemprunteur
      ? [{ role: "coemprunteur" as const, situation: situationCoemprunteur, debutCdi: debutCo, nom: nomCoemprunteur ?? "" }]
      : []),
  ];
  const comptes = comptesDepuisForm(form, avecCoemprunteur, nomEmprunteur, nomCoemprunteur);
  const credits = creditsDepuisForm(form);
  const groupes = groupesJustificatifs(entrees, reference, {
    avisCommun: avecCoemprunteur,
    comptes,
    credits,
  });
  const slots = groupes.flatMap((g) => g.slots);
  const slotParCle = new Map(slots.map((s) => [s.cle, s]));

  const fichiers = slots.flatMap((slot) => {
    const fichier = form.get(slot.cle);
    return fichier instanceof File && fichier.name && fichier.size
      ? [{ slot, fichier }]
      : [];
  });
  if (fichiers.reduce((total, { fichier }) => total + fichier.size, 0) > tailleDossier) {
    return { erreur: "Les pièces jointes dépassent 25 Mo au total." };
  }

  const pieces: {
    categorie: string;
    role: RolePersonne;
    nom: string;
    type: string;
    contenu: Buffer;
    motif: string | null;
    revision: string | null;
    motifLisibilite: string | null;
    hash: string;
    statutLecture: string;
    detailLecture: string | null;
  }[] = [];

  for (const { slot, fichier } of fichiers) {
    const pieceLue = await lirePiece(fichier, slot.libelle, slot.categorie);
    if ("erreur" in pieceLue) return { erreur: pieceLue.erreur };
    pieces.push({
      categorie: slot.cle,
      role: slot.role,
      nom: pieceLue.nom,
      type: pieceLue.type,
      contenu: pieceLue.contenu,
      motif: pieceLue.motif,
      revision: pieceLue.revision,
      motifLisibilite: pieceLue.motifLisibilite,
      hash: pieceLue.hash,
      statutLecture: pieceLue.statutLecture,
      detailLecture: pieceLue.detailLecture,
    });
  }

  // Pièces attendues non déposées → complément ultérieur autorisé (dossier incomplet OK).
  const deposees = new Set(pieces.map((p) => p.categorie));
  const manquantes = slots.filter((s) => s.obligatoire && !deposees.has(s.cle)).map((s) => s.cle);
  // Compat CDI historique (contrat / fiscal) si présent dans la checklist.
  for (const legacy of [piece, pieceCo]) {
    if (!legacy) continue;
    const viaSlot = [...slotParCle.values()].some((s) => s.categorie === legacy || s.cle === legacy || s.cle.endsWith("contrat"));
    if (!viaSlot && !deposees.has(legacy) && !manquantes.includes(legacy)) {
      manquantes.push(legacy);
    }
  }

  const id = randomUUID();
  const db = await database();
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO dossiers (id, nom, prix, apport, duree, taux, revenu, charges, bulletin_demo,
                              type_bien, situation, situation_coemprunteur, revenu_coemprunteur, debut_cdi, debut_cdi_co, pieces_requises,
                              situation_familiale, cabinet_destinataire, cabinet_id, nom_emprunteur, nom_coemprunteur,
                              attribution_historique)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$18,$19,$20,$21::jsonb)`,
      [id, nom, prix, apport, duree, taux, revenu, charges, form.get("bulletin") === "on",
        typeBien, situation, situationCoemprunteur, revenuCoemprunteur, debut, debutCo, manquantes,
        situationFamiliale, cabinetDestinataire, nomEmprunteur, nomCoemprunteur,
        JSON.stringify([{
          at: new Date().toISOString(),
          de: null,
          vers: cabinetDestinataire,
          motif: "Choix client / dépôt",
          acteur: "client-demo",
        }])],
    );
    await client.query(
      `INSERT INTO dossier_journal (dossier_id, type, acteur_code, acteur_role, detail)
       VALUES ($1::uuid, 'depot', 'client-demo', 'client', $2)`,
      [id, `Dépôt client → ${cabinetDestinataire}`],
    );
    for (const pieceDepot of pieces) {
      await client.query(
        `INSERT INTO justificatifs (dossier_id, categorie, nom, media_type, contenu, motif_identite, revision_identite, motif_lisibilite, contenu_hash, personne_role, statut_lecture, detail_lecture)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [id, pieceDepot.categorie, pieceDepot.nom, pieceDepot.type, pieceDepot.contenu, pieceDepot.motif, pieceDepot.revision,
          pieceDepot.motifLisibilite ?? null, pieceDepot.hash, pieceDepot.role, pieceDepot.statutLecture, pieceDepot.detailLecture],
      );
      // Photo floue / illisible : signal courtier via motif_lisibilite, aucune relance auto.
      if (pieceDepot.motifLisibilite) {
        await client.query(
          `INSERT INTO dossier_journal (dossier_id, type, acteur_code, acteur_role, detail)
           VALUES ($1::uuid, 'depot', 'systeme', 'systeme', $2)`,
          [id, `Lisibilité à revoir (courtier) · ${pieceDepot.categorie} · pas de relance client`],
        );
      }
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return { id };
}
