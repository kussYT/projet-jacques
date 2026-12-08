export type PageLue = {
  page: number;
  methode: "PDF" | "OCR";
  titulaire: string | null;
  mois: string | null;
  netVerse: number | null;
  netAvantImpot: number | null;
  /** Net imposable mensuel (prioritaire JACQ-27 / hypothèse R5). */
  netImposable?: number | null;
  /** Cumul annuel figurant sur le bulletin. */
  cumulAnnuel?: number | null;
  revenuFiscalReference?: number | null;
  /** « Revenus globaux » modèle Jacques (JACQ-28) — hypothèse R9. */
  revenusGlobaux?: number | null;
  anneeFiscale?: number | null;
  motifRevueRevenu?: boolean;
};

const normaliser = (texte: string) => texte.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase();
const jetonsNom = (nom: string) => normaliser(nom).match(/\p{L}+/gu)?.sort().join(" ") ?? "";

export function titulaire(page: PageLue, attendu: string) {
  if (!page.titulaire) return "À vérifier";
  return jetonsNom(page.titulaire) === jetonsNom(attendu) ? "Concorde" : "Nom différent";
}

export const euroCentimes = (centimes: number) => new Intl.NumberFormat("fr-FR", {
  style: "currency", currency: "EUR",
}).format(centimes / 100);

export const libelleMois = (mois: string) => new Intl.DateTimeFormat("fr-FR", {
  month: "long", year: "numeric", timeZone: "UTC",
}).format(new Date(mois + "-01T00:00:00Z"));

export type FichierLu = {
  id: string;
  type: "identite" | "bulletin" | "fiscal" | "releve" | "tableau" | "compromis" | "offre";
  nom: string;
  pages: PageLue[];
  /** Rattachement emprunteur / co-emprunteur / commun (JACQ-21 / preuve). */
  personneRole?: "emprunteur" | "coemprunteur" | "commun";
};

export type LotLu = {
  nom: string;
  annee: number;
  fichiers: FichierLu[];
  nomCoemprunteur?: string | null;
};

export function couverture(lot: LotLu, role: FichierLu["personneRole"] = "emprunteur", nomAttendu = lot.nom) {
  const mois = Array.from({ length: 12 }, (_, index) => {
    const cle = `${lot.annee}-${String(index + 1).padStart(2, "0")}`;
    const pages = lot.fichiers
      .filter((fichier) => fichier.type === "bulletin" && (fichier.personneRole ?? "emprunteur") === role)
      .flatMap((fichier) =>
        fichier.pages.filter((page) => page.mois === cle).map((page) => ({ fichier, page })),
      );
    const concordantes = pages.filter(({ page }) => titulaire(page, nomAttendu) === "Concorde");
    const etat = pages.length === 0 ? "Manquant"
      : concordantes.length === 0 ? "Titulaire à vérifier"
      : concordantes.length > 1 ? "Doublon"
      : pages.length > 1 || concordantes[0].page.netVerse === null ? "À vérifier" : "Lu";
    return { cle, pages, etat };
  });
  const incertitudePeriode = lot.fichiers.some((f) =>
    f.type === "bulletin" && (f.personneRole ?? "emprunteur") === role && f.pages.some((page) => !page.mois),
  );
  return { mois, incertitudePeriode };
}

/** Localise la page bulletin d’un mois pour une personne (preuve au clic). */
export function preuveBulletin(lot: LotLu, role: NonNullable<FichierLu["personneRole"]>, mois: string, nomAttendu: string) {
  const candidats = lot.fichiers
    .filter((fichier) => fichier.type === "bulletin" && (fichier.personneRole ?? "emprunteur") === role)
    .flatMap((fichier) => fichier.pages
      .filter((page) => page.mois === mois && titulaire(page, nomAttendu) === "Concorde")
      .map((page) => ({ fichier, page })));
  return candidats.length === 1 ? candidats[0] : null;
}

function montant(texte: string, libelle: string) {
  const valeurs = [...texte.matchAll(new RegExp(
    `^${libelle}[ \\t:]*[\\n]?[ \\t]*((?:\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+|\\d+)[,.]\\d{2})[ \\t]*(?:€|EUR)?[ \\t]*$`, "gm",
  ))].map((correspondance) => Number(correspondance[1].replace(/\s|[,.]/g, "")));
  const uniques = [...new Set(valeurs)];
  return uniques.length === 1 && Number.isSafeInteger(uniques[0]) ? uniques[0] : null;
}

export function lireChamps(texte: string, page: number, methode: PageLue["methode"]): PageLue {
  const lignes = texte.split(/\r?\n/).map((ligne) => ligne.trim().replace(/\s+/g, " ")).join("\n");
  const source = normaliser(lignes);
  const personnes = [...lignes.matchAll(/^(?:Nom(?: et pr[eé]noms?)?|Salari[eé]|Titulaire)\s*:\s*([\p{L}\p{M} .’'-]+)$/gimu)]
    .map((trouve) => trouve[1].trim());
  const prenoms = lignes.match(/^Pr[eé]noms?\s*:\s*([\p{L}\p{M} .’'-]+)$/imu)?.[1];
  const nom = [...new Set(personnes)].length === 1 ? personnes[0] + (prenoms ? " " + prenoms : "") : null;
  const periodes = [...source.matchAll(/^(?:PERIODE(?: DE PAIE)?\s*:?(?: DU)?|PAIE DU)\s*(?:\d{2}\/)?(0[1-9]|1[0-2])\/(20\d{2})(?=\s|$)/gm)]
    .map((trouve) => `${trouve[2]}-${trouve[1]}`);
  const unique = [...new Set(periodes)];
  const annees = [...new Set([...source.matchAll(/^ANNEE (?:DES )?REVENUS[ :]*(20\d{2})$/gm)].map((m) => Number(m[1])))];
  const netImposable = montant(source, "NET IMPOSABLE(?: MENSUEL)?");
  const cumulAnnuel = montant(source, "CUMUL(?: ANNUEL)?(?: NET(?: IMPOSABLE)?)?");
  const revenusGlobaux = montant(source, "REVENUS GLOBAUX");
  return {
    page, methode, titulaire: nom, mois: unique.length === 1 ? unique[0] : null,
    netVerse: montant(source, "NET (?:A PAYER(?: AU SALARIE)?|VERSE|PAYE)"),
    revenuFiscalReference: montant(source, "REVENU FISCAL DE REFERENCE"),
    revenusGlobaux,
    anneeFiscale: annees.length === 1 ? annees[0] : null,
    motifRevueRevenu: /\b(?:PRIMES?|COMMISSIONS?|13(?:E|EME) MOIS|ABSENCES?|ENTREE|SORTIE|REGULARISATION|HEURES SUPPLEMENTAIRES)\b/.test(source),
    netAvantImpot: montant(source, "NET A PAYER AVANT (?:IMPOT(?: SUR LE REVENU)?|PAS)")
      ?? montant(source, "NET AVANT IMPOT"),
    netImposable,
    cumulAnnuel,
  };
}
