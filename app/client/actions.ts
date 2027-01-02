"use server";

import { exigerAccesDemo } from "@/lib/acces-demo";

import { cookies } from "next/headers";
import { empreinteSuivi } from "@/lib/suivi-client";
import { lireActeurDemo } from "@/lib/acteur-demo";
import { createHash, randomUUID } from "node:crypto";
import { database } from "@/lib/db";
import { biens, dateParis, pieceCDI, situations, tailleDossier } from "@/lib/dossier";
import { cabinetsDemo, situationsFamiliales, type RolePersonne } from "@/lib/personnes";
import {
  comptesPersonnels,
  groupesJustificatifs,
  type CompteChecklist,
  type CreditChecklist,
} from "@/lib/checklist-pieces";

import { lirePiece } from "@/lib/pieces";

function comptesDepuisForm(form: FormData, avecCo: boolean, nomEmp: string, nomCo: string | null): CompteChecklist[] {
  const comptes = comptesPersonnels("emprunteur", nomEmp, Number(form.get("nbEmp") ?? 1));
  if (avecCo) {
    comptes.push(...comptesPersonnels("coemprunteur", nomCo || "Co-emprunteur", Number(form.get("nbCo") ?? 1)));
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

const empreinteInvitation=(token:string)=>createHash("sha256").update(token).digest("hex");

export async function inviter(){
  await exigerAccesDemo();
  const acteur=await lireActeurDemo();
  if(acteur.revoque || !acteur.cabinetId || !Object.hasOwn(cabinetsDemo,acteur.cabinetId) ||
    !["courtier","responsable"].includes(acteur.role)) return null;
  const token=randomUUID();
  await (await database()).query(
    "INSERT INTO invitations_projet(empreinte,cabinet,auteur,expiration) VALUES($1,$2,$3,now()+interval '24 hours')",
    [empreinteInvitation(token),acteur.cabinetId,acteur.code]);
  return "/client?invitation="+token+"&cabinet="+encodeURIComponent(acteur.cabinetId);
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
  if (!nom || nom.length > 100 || !nomEmprunteur || nomEmprunteur.length > 100 || valeurs.some((valeur, index) => index !== 3 && !valeur)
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
    avisCommun: avecCoemprunteur && form.get("avisCommun") === "on",
    comptes,
    credits,
  });
  const slots = groupes.flatMap((g) => g.slots);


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
    if (pieces.some(p=>p.hash===pieceLue.hash)) {
      return {erreur: slot.libelle+" · ce fichier est déjà sélectionné ailleurs. Retire le doublon ou choisis une autre pièce."};
    }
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
  const id = randomUUID();
  const secret = randomUUID();
  const db = await database();
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    if(form.has("invitation")){
      const token=String(form.get("invitation"));
      const acteur=await lireActeurDemo();
      const resultat=acteur.role==="client"&&!acteur.revoque && await client.query(
        "UPDATE invitations_projet SET utilisee=now() WHERE empreinte=$1 AND cabinet=$2 AND expiration>now() AND utilisee IS NULL RETURNING auteur",
        [empreinteInvitation(token),cabinetDestinataire]);
      if(!resultat || !resultat.rowCount){
        await client.query("ROLLBACK");
        return {erreur:"Invitation invalide, expirée ou déjà utilisée. Utilise un profil client et le lien d’origine."};
      }
    }
    await client.query(
      `INSERT INTO dossiers (id, nom, prix, apport, duree, taux, revenu, charges, bulletin_demo,
                              type_bien, situation, situation_coemprunteur, revenu_coemprunteur, debut_cdi, debut_cdi_co, pieces_requises,
                              situation_familiale, cabinet_destinataire, cabinet_id, nom_emprunteur, nom_coemprunteur,
                              attribution_historique)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$18,$19,$20,$21::jsonb)`,
      [id, nom, prix, apport, duree, valeurs[3] ? taux : null, revenu, charges, form.get("bulletin") === "on",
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
    await client.query("UPDATE dossiers SET suivi_hash = $1 WHERE id = $2", [empreinteSuivi(secret), id]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  (await cookies()).set("suivi_" + id, secret, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
    path: "/client/suivi/" + id,
  });
  return { id };
}
