import { facesIdentite } from "./identite";
import { pieceCDI } from "./dossier";
import type { RolePersonne } from "./personnes";

export type SlotPiece = {
  cle: string;
  libelle: string;
  role: RolePersonne;
  categorie: string;
  /** Mois YYYY-MM pour un bulletin ciblé, sinon null. */
  mois: string | null;
  obligatoire: boolean;
  /** Compte bancaire (personnel ou joint) rattaché. */
  compteId?: string | null;
  /** Crédit encours rattaché (tableau d’amortissement). */
  creditId?: string | null;
};

export type GroupePiece = {
  id: string;
  /** Ex. « 3 derniers bulletins · 1/3 reçu ». */
  titre: string;
  /** Sous-libellé (personne, compte, crédit). */
  contexte: string;
  /** Organisation : personne | compte | crédit | commun. */
  organisation: "personne" | "compte" | "credit" | "commun";
  role: RolePersonne;
  categorie: string;
  slots: SlotPiece[];
  /** Compteur dérivé des pièces réellement reçues (clés présentes). */
  recu: number;
  attendu: number;
  /** Mois attendus (bulletins uniquement). */
  moisAttendus?: string[];
};

export type CompteChecklist = {
  id: string;
  libelle: string;
  /** personnel rattaché à un rôle, ou joint (commun aux deux). */
  type: "personnel" | "joint";
  role?: RolePersonne;
};

export type CreditChecklist = {
  id: string;
  libelle: string;
};

/**
 * Hypothèse H-déc (non validée par Jacques) : date d’étude = référence fournie
 * (ouverture / première collecte). Trois derniers mois civils + décembre N−1,
 * dédupliqués (R1/R2 hypothèses).
 * Le corpus OCR « 12 mois » (fixtures/serie-reference-2025) reste un test technique
 * et n’impacte pas l’écran client.
 */
export function moisBulletinsSalaries(referenceISO: string): string[] {
  const [anneeRef, moisRef] = referenceISO.split("-").map(Number);
  if (!anneeRef || !moisRef) return [];
  const derniers: string[] = [];
  for (let i = 1; i <= 3; i++) {
    const date = new Date(Date.UTC(anneeRef, moisRef - 1 - i, 1));
    derniers.push(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  const decembre = `${anneeRef - 1}-12`;
  return [...new Set([decembre, ...derniers])].sort();
}

/** Trois derniers mois civils seuls (hors décembre N−1 dédié). */
export function troisDerniersMoisBulletins(referenceISO: string): string[] {
  const [anneeRef, moisRef] = referenceISO.split("-").map(Number);
  if (!anneeRef || !moisRef) return [];
  const derniers: string[] = [];
  for (let i = 1; i <= 3; i++) {
    const date = new Date(Date.UTC(anneeRef, moisRef - 1 - i, 1));
    derniers.push(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return derniers.reverse();
}

export function libelleMoisCourt(mois: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    month: "long", year: "numeric", timeZone: "UTC",
  }).format(new Date(`${mois}-01T00:00:00Z`));
}

/** Compteur affiché : « 1/3 reçu », « 2/3 relevés reçus ». */
export function libelleCompteur(recu: number, attendu: number, unite: "reçu" | "relevé reçu" | "face reçue" = "reçu") {
  if (unite === "relevé reçu") {
    return `${recu}/${attendu} relevé${attendu > 1 ? "s" : ""} reçu${recu > 1 || attendu > 1 ? "s" : ""}`;
  }
  if (unite === "face reçue") {
    return `${recu}/${attendu} face${attendu > 1 ? "s" : ""} reçue${recu > 1 || attendu > 1 ? "s" : ""}`;
  }
  return `${recu}/${attendu} reçu${recu > 1 || attendu > 1 ? "s" : ""}`;
}

type EntreeChecklist = {
  role: RolePersonne;
  situation: string | null;
  debutCdi: string | null;
  /** @deprecated préférer `comptes` structurés */
  comptes?: number;
  /** @deprecated préférer `credits` structurés */
  credits?: number;
  nom?: string;
};

export type OptionsChecklist = {
  avisCommun?: boolean;
  /** Comptes bancaires (personnel / joint). Défaut : 1 compte personnel par personne. */
  comptes?: CompteChecklist[];
  /** Crédits encours — un tableau d’amortissement par crédit. */
  credits?: CreditChecklist[];
  /** Clés de pièces déjà reçues / sélectionnées (compteur UI). */
  recues?: ReadonlySet<string> | readonly string[];
};

function setRecues(recues?: OptionsChecklist["recues"]): Set<string> {
  if (!recues) return new Set();
  return recues instanceof Set ? recues : new Set(recues);
}

function nomPour(entree: EntreeChecklist) {
  if (entree.nom?.trim()) return entree.nom.trim();
  return entree.role === "coemprunteur" ? "Co-emprunteur" : "Emprunteur";
}

function comptesParDefaut(entrees: EntreeChecklist[]): CompteChecklist[] {
  return entrees
    .filter((e) => e.role === "emprunteur" || e.role === "coemprunteur")
    .map((e) => ({
      id: e.role === "coemprunteur" ? "compte_co_1" : "compte_emp_1",
      libelle: `Compte personnel · ${nomPour(e)}`,
      type: "personnel" as const,
      role: e.role,
    }));
}

/**
 * Liste de pièces par personne (JACQ-21) + décembre / trois derniers (JACQ-22).
 * Pièces communes (avis) une seule fois via role `commun`.
 * Compte joint / avis commun : un seul dépôt rattache les deux personnes.
 */
export function checklistPieces(
  entrees: EntreeChecklist[],
  referenceISO: string,
  options: OptionsChecklist = {},
): SlotPiece[] {
  return groupesJustificatifs(entrees, referenceISO, options).flatMap((g) => g.slots);
}

/**
 * Groupes UI « Justificatifs » avec compteurs (JACQ-97).
 * Le décompte vient des clés réellement présentes dans `options.recues`.
 */
export function comptesPersonnels(role: "emprunteur" | "coemprunteur", nom: string, nombre: number): CompteChecklist[] {
  const prefix = role === "emprunteur" ? "emp" : "co";
  if (!Number.isInteger(nombre) || nombre < 0 || nombre > 25) throw new Error("Nombre de comptes incorrect");
  return Array.from({ length: nombre }, (_, index) => ({
    id: `compte_${prefix}_${index + 1}`,
    libelle: `Compte personnel ${index + 1} · ${nom}`,
    type: "personnel",
    role,
  }));
}

export function groupesJustificatifs(
  entrees: EntreeChecklist[],
  referenceISO: string,
  options: OptionsChecklist = {},
): GroupePiece[] {
  const groupes: GroupePiece[] = [];
  const avisCommun = options.avisCommun ?? entrees.length > 1;
  const recues = setRecues(options.recues);
  const comptes = options.comptes ?? comptesParDefaut(entrees);
  const credits = options.credits ?? [];

  const pushGroupe = (
    groupe: Omit<GroupePiece, "recu" | "attendu" | "titre"> & {
      titreBase: string;
      unite?: "reçu" | "relevé reçu" | "face reçue";
    },
  ) => {
    const attendu = groupe.slots.length;
    const recu = groupe.slots.filter((s) => recues.has(s.cle)).length;
    const unite = groupe.unite ?? "reçu";
    groupes.push({
      id: groupe.id,
      titre: `${groupe.titreBase} · ${libelleCompteur(recu, attendu, unite)}`,
      contexte: groupe.contexte,
      organisation: groupe.organisation,
      role: groupe.role,
      categorie: groupe.categorie,
      slots: groupe.slots,
      recu,
      attendu,
      moisAttendus: groupe.moisAttendus,
    });
  };

  for (const entree of entrees) {
    if (entree.role !== "emprunteur" && entree.role !== "coemprunteur") continue;
    const prefix = entree.role === "coemprunteur" ? "co_" : "";
    const qui = nomPour(entree);

    const slotsIdentite: SlotPiece[] = Object.entries(facesIdentite).map(([face, libelle]) => ({
      cle: `${prefix}${face}`,
      libelle: `${libelle} · ${qui}`,
      role: entree.role,
      categorie: face,
      mois: null,
      obligatoire: true,
    }));
    pushGroupe({
      id: `${entree.role}_identite`,
      titreBase: `Pièce d’identité`,
      contexte: qui,
      organisation: "personne",
      role: entree.role,
      categorie: "identite",
      slots: slotsIdentite,
      unite: "face reçue" as const,
    });

    pushGroupe({
      id: `${entree.role}_domicile`,
      titreBase: `Justificatif de domicile`,
      contexte: qui,
      organisation: "personne",
      role: entree.role,
      categorie: "domicile",
      slots: [{
        cle: `${prefix}domicile`,
        libelle: `Justificatif de domicile · ${qui}`,
        role: entree.role,
        categorie: "domicile",
        mois: null,
        obligatoire: true,
      }],
    });

    const salarie = entree.situation === "public" || entree.situation === "salarie" || entree.situation === "cdi";
    if (salarie) {
      const moisAttendus = moisBulletinsSalaries(referenceISO);
      const trois = troisDerniersMoisBulletins(referenceISO);
      const slotsBulletins: SlotPiece[] = moisAttendus.map((mois) => ({
        cle: `${prefix}bulletin_${mois}`,
        libelle: `Bulletin · ${libelleMoisCourt(mois)} · ${qui}`,
        role: entree.role,
        categorie: "salaire",
        mois,
        obligatoire: true,
      }));
      const nbTrois = trois.length;
      const titreBase = moisAttendus.length === nbTrois
        ? `${nbTrois} derniers bulletins`
        : `${nbTrois} derniers bulletins + décembre N−1`;
      pushGroupe({
        id: `${entree.role}_bulletins`,
        titreBase,
        contexte: qui,
        organisation: "personne",
        role: entree.role,
        categorie: "salaire",
        slots: slotsBulletins,
        moisAttendus,
        unite: "reçu",
      });
    }

    if (!avisCommun) {
      const annee = Number(referenceISO.slice(0, 4));
      const slotsAvis: SlotPiece[] = [1, 2].map((offset) => ({
        cle: `${prefix}avis_${annee - offset}`,
        libelle: `Avis d’imposition · ${offset === 1 ? "dernier disponible" : "précédent"} · ${qui}`,
        role: entree.role,
        categorie: "impots",
        mois: null,
        obligatoire: true,
      }));
      pushGroupe({
        id: `${entree.role}_avis`,
        titreBase: `2 derniers avis d’imposition`,
        contexte: qui,
        organisation: "personne",
        role: entree.role,
        categorie: "impots",
        slots: slotsAvis,
      });
    }

    if (entree.situation === "cdi" && entree.debutCdi) {
      const piece = pieceCDI(entree.debutCdi, entree.role === "coemprunteur", referenceISO);
      if (piece === "contrat" || piece === "contrat_co") {
        pushGroupe({
          id: `${entree.role}_contrat`,
          titreBase: `Contrat de travail`,
          contexte: qui,
          organisation: "personne",
          role: entree.role,
          categorie: piece,
          slots: [{
            cle: `${prefix}contrat`,
            libelle: `Contrat de travail · ${qui}`,
            role: entree.role,
            categorie: piece,
            mois: null,
            obligatoire: true,
          }],
        });
      }
    }
  }

  if (avisCommun && entrees.some((e) => e.role === "emprunteur" || e.role === "coemprunteur")) {
    const annee = Number(referenceISO.slice(0, 4));
    const slotsAvis: SlotPiece[] = [1, 2].map((offset) => ({
      cle: `commun_avis_${annee - offset}`,
      libelle: `Avis d’imposition · ${offset === 1 ? "dernier disponible" : "précédent"} · foyer (commun)`,
      role: "commun",
      categorie: "impots",
      mois: null,
      obligatoire: true,
    }));
    pushGroupe({
      id: "commun_avis",
      titreBase: `2 derniers avis d’imposition`,
      contexte: "Foyer — un dépôt rattache les deux personnes",
      organisation: "commun",
      role: "commun",
      categorie: "impots",
      slots: slotsAvis,
    });
  }

  for (const compte of comptes) {
    const prefixCompte = compte.type === "joint"
      ? `joint_${compte.id}`
      : `${compte.role === "coemprunteur" ? "co_" : ""}${compte.id}`;
    const roleCompte: RolePersonne = compte.type === "joint" ? "commun" : (compte.role ?? "emprunteur");
    const slotsReleves: SlotPiece[] = [1, 2, 3].map((j) => ({
      cle: `${prefixCompte}_releve_${j}`,
      libelle: `Relevé ${j}/3 · ${compte.libelle}`,
      role: roleCompte,
      categorie: "banque",
      mois: null,
      obligatoire: true,
      compteId: compte.id,
    }));
    pushGroupe({
      id: `compte_${compte.id}`,
      titreBase: compte.type === "joint" ? "Compte joint" : compte.libelle,
      contexte: compte.type === "joint"
        ? "Un dépôt rattache les deux personnes"
        : (compte.role === "coemprunteur" ? "Co-emprunteur" : "Emprunteur"),
      organisation: "compte",
      role: roleCompte,
      categorie: "banque",
      slots: slotsReleves,
      unite: "relevé reçu" as const,
    });
  }

  for (const [index, credit] of credits.entries()) {
    const n = index + 1;
    pushGroupe({
      id: `credit_${credit.id}`,
      titreBase: `Tableau d’amortissement`,
      contexte: credit.libelle || `Crédit ${n}`,
      organisation: "credit",
      role: "commun",
      categorie: "credits",
      slots: [{
        cle: `credit_${credit.id}`,
        libelle: `Tableau d’amortissement · ${credit.libelle || `Crédit ${n}`}`,
        role: "commun",
        categorie: "credits",
        mois: null,
        obligatoire: true,
        creditId: credit.id,
      }],
    });
  }

  return groupes;
}

/** Titre court pour une ligne de compteur (tests / UI). */
export function titreCompteurGroupe(groupe: Pick<GroupePiece, "titre">) {
  return groupe.titre;
}

/** Libellé de secours pour une clé de slot (suivi / courtier). */
export function libelleSlot(cle: string): string {
  if (cle.startsWith("commun_avis_")) return `Avis d’imposition ${cle.slice("commun_avis_".length)} · foyer`;
  const avis = cle.match(/^(?:co_)?avis_(\d{4})$/);
  if (avis) return `Avis d’imposition ${avis[1]}`;
  const bulletin = cle.match(/^(?:co_)?bulletin_(\d{4}-\d{2})$/);
  if (bulletin) return `Bulletin · ${libelleMoisCourt(bulletin[1])}`;
  const releve = cle.match(/^(?:co_|joint_)?.+_releve_(\d)$/);
  if (releve) return `Relevé bancaire ${releve[1]}/3`;
  if (cle.startsWith("credit_")) return `Tableau d’amortissement · ${cle.replace("credit_", "").replace("pret_", "Crédit ")}`;
  if (cle.endsWith("domicile") || cle === "domicile" || cle === "co_domicile") return "Justificatif de domicile";
  if (cle.includes("contrat")) return "Contrat de travail";
  if (cle.includes("recto")) return "Pièce d’identité · recto";
  if (cle.includes("verso")) return "Pièce d’identité · verso";
  return cle.replace(/_/g, " ");
}
