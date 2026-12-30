/** Limite d’envoi analyse documentaire (partagée UI + OCR). */
export const maxPagesLot = 18;

export type TypePieceAnalyse =
  | "identite"
  | "bulletin"
  | "fiscal"
  | "releve"
  | "tableau"
  | "compromis"
  | "offre"
  | "bail"
  | "caf"
  | "livret"
  | "cadastre"
  | "plan"
  | "facture";

export type PageLue = {
  operations?: import("./lecture-credits").OperationReleve[];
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
  /** Champs optionnels pièces hors paie / fiscal (jamais inventés). */
  loyerMensuel?: number | null;
  chargesLocatives?: number | null;
  dureeBail?: string | null;
  prixAcquisition?: number | null;
  suggestionRole?: "emprunteur" | "coemprunteur" | null;
  champsManquants?: string[];
  /** Double lecture script↔IA (JACQ-87) — optionnel, jamais inventé. */
  doubleLecture?: {
    iaEtat: "lu" | "indisponible" | "illisible" | "schema_invalide" | "desactive";
    champs: {
      champ: string;
      script: string | number | null;
      ia: string | number | null;
      valeur: string | number | null;
      statut: "accord" | "desaccord" | "script_seul" | "ia_seule" | "absent";
      confiance: "haute" | "a_verifier";
    }[];
  };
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
  type: TypePieceAnalyse;
  nom: string;
  pages: PageLue[];
  /** Rattachement emprunteur / co-emprunteur / commun (JACQ-21 / preuve). */
  personneRole?: "emprunteur" | "coemprunteur" | "commun";
  /** lisible | converti | manuel — JACQ formats fichiers. */
  statutLecture?: "lisible" | "converti" | "manuel";
  detailLecture?: string | null;
};

export type LotLu = {
  nom: string;
  annee: number;
  fichiers: FichierLu[];
  nomCoemprunteur?: string | null;
};

export const libellesTypePiece: Record<TypePieceAnalyse, string> = {
  identite: "Identité",
  bulletin: "Bulletin",
  fiscal: "Fiscal",
  releve: "Relevé",
  tableau: "Tableau d’amortissement",
  compromis: "Compromis",
  offre: "Offre de prêt",
  bail: "Bail",
  caf: "Attestation CAF",
  livret: "Livret de famille",
  cadastre: "Cadastre",
  plan: "Plan",
  facture: "Facture / domicile",
};

const MOIS_LITTERAUX: Record<string, string> = {
  JANVIER: "01", JANV: "01",
  FEVRIER: "02", FEVR: "02", FEV: "02",
  MARS: "03",
  AVRIL: "04", AVR: "04",
  MAI: "05",
  JUIN: "06",
  JUILLET: "07", JUIL: "07",
  AOUT: "08",
  SEPTEMBRE: "09", SEPT: "09", SEP: "09",
  OCTOBRE: "10", OCT: "10",
  NOVEMBRE: "11", NOV: "11",
  DECEMBRE: "12", DEC: "12",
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

function parseMontantFr(brut: string): number | null {
  const nettoye = brut.replace(/[€EUR]/gi, "").replace(/[\u00a0\u202f]/g, " ").trim();
  if (!/^(?:\d{1,3}(?: \d{3})+|\d+)(?:[,.]\d{2})?$/.test(nettoye)) return null;
  // Convention repo : « 2 200,00 » → 220000 centimes (espaces + séparateurs retirés).
  if (/[,.]\d{2}$/.test(nettoye)) {
    const centimes = Number(nettoye.replace(/\s|[,.]/g, ""));
    return Number.isSafeInteger(centimes) && centimes >= 0 ? centimes : null;
  }
  const euros = Number(nettoye.replace(/\s/g, ""));
  return Number.isSafeInteger(euros) && euros >= 0 ? euros * 100 : null;
}

function montant(texte: string, libelle: string) {
  const valeurs = [...texte.matchAll(new RegExp(
    `^${libelle}[ \\t:]*[\\n]?[ \\t]*((?:\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+|\\d+)[,.]\\d{2})[ \\t]*(?:€|EUR)?[ \\t]*$`, "gm",
  ))].map((correspondance) => parseMontantFr(correspondance[1])).filter((v): v is number => v != null);
  const uniques = [...new Set(valeurs)];
  return uniques.length === 1 ? uniques[0] : null;
}

/** Montant voisin (même ligne ou 1–2 lignes suivantes) — pour OCR fragmenté. */
function montantVoisin(source: string, ancre: RegExp): number | null {
  const lignes = source.split(/\n/);
  const candidats: number[] = [];
  for (let i = 0; i < lignes.length; i++) {
    if (!ancre.test(lignes[i])) continue;
    const fenetre = [lignes[i], lignes[i + 1] ?? "", lignes[i + 2] ?? ""].join(" ");
    for (const m of fenetre.matchAll(/((?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)[,.]\d{2}|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:\s*(?:€|EUR))?/g)) {
      const v = parseMontantFr(m[1]);
      if (v != null && v > 0) candidats.push(v);
    }
  }
  const uniques = [...new Set(candidats)];
  return uniques.length === 1 ? uniques[0] : null;
}

function lirePeriodes(source: string): string[] {
  const periodes: string[] = [];
  const moisLit = "JANVIER|JANV|FEVRIER|FEVR|FEV|MARS|AVRIL|AVR|MAI|JUIN|JUILLET|JUIL|AOUT|SEPTEMBRE|SEPT|SEP|OCTOBRE|OCT|NOVEMBRE|NOV|DECEMBRE|DEC";
  for (const trouve of source.matchAll(
    /(?:PERIODE(?:\s+DE\s+PAIE)?|PAIE(?:\s+DU)?|MOIS(?:\s+DE)?)\s*[:\-]?\s*(?:DU\s+)?(?:\d{1,2}\s*[\/.\-]\s*)?(0[1-9]|1[0-2]|[1-9])\s*[\/.\-]\s*(20\d{2})/g,
  )) {
    periodes.push(`${trouve[2]}-${String(trouve[1]).padStart(2, "0")}`);
  }
  // « PERIODE : décembre 2025 » / « PERIODE : DECEMBRE » + année voisine.
  for (const trouve of source.matchAll(
    new RegExp(`(?:PERIODE(?:\\s+DE\\s+PAIE)?|PAIE)\\s*[:\\-]?\\s*(${moisLit})\\s*(20\\d{2})?`, "g"),
  )) {
    const mm = MOIS_LITTERAUX[trouve[1]];
    if (!mm) continue;
    if (trouve[2]) periodes.push(`${trouve[2]}-${mm}`);
    else {
      // Année sur la même ligne ou la suivante après le match.
      const idx = trouve.index ?? 0;
      const suite = source.slice(idx, idx + 80);
      const an = suite.match(/\b(20\d{2})\b/)?.[1];
      if (an) periodes.push(`${an}-${mm}`);
    }
  }
  for (const trouve of source.matchAll(
    new RegExp(`\\b(${moisLit})\\s+(20\\d{2})\\b`, "g"),
  )) {
    const mm = MOIS_LITTERAUX[trouve[1]];
    if (mm) periodes.push(`${trouve[2]}-${mm}`);
  }
  // MM/YYYY isolé près d’une ancre période (pas toutes les dates du document).
  for (const trouve of source.matchAll(
    /(?:PERIODE|PAIE|MOIS)[^\n]{0,40}\b(0[1-9]|1[0-2])[\/.\-](20\d{2})\b/g,
  )) {
    periodes.push(`${trouve[2]}-${trouve[1]}`);
  }
  return [...new Set(periodes)];
}

function lireTitulaire(lignesBrutes: string, source: string): string | null {
  const personnes: string[] = [];
  // Toujours matcher sur texte normalisé (accents) pour les libellés.
  const patterns = [
    /^(?:NOM(?: ET PRENOMS?)?|SALARIE(?:E)?|TITULAIRE|ASSURE(?:E)?|BENEFICIAIRE)\s*[:\-]\s*([\p{L}\p{M} .’'-]{2,80})$/gimu,
    /^(?:NOM(?: ET PRENOMS?)?|SALARIE(?:E)?|TITULAIRE)\s+([\p{L}\p{M} .’'-]{2,80})$/gimu,
  ];
  for (const re of patterns) {
    for (const m of source.matchAll(re)) personnes.push(m[1].trim());
  }
  // Civilité + nom (même ligne uniquement — \s ne doit pas traverser les retours).
  for (const m of source.matchAll(
    /\b(?:MONSIEUR|MADAME|MADEMOISELLE|MME|MLLE|MR\.?|M\.)[ \t]+([\p{L}\p{M}]+(?:[ \t]+[\p{L}\p{M}]+){0,3})\b/gimu,
  )) {
    const nom = m[1].replace(/[ \t]+/g, " ").trim();
    if (!/^(PERIODE|PAIE|NET|BRUT|EMPLOYEUR|MATRICULE|BULLETIN|SALAIRE)/.test(nom)
      && !/\bMATRICULE\b/.test(nom)) {
      personnes.push(nom);
    }
  }
  // Matricule voisin : lignes autour.
  const lignes = source.split(/\n/);
  for (let i = 0; i < lignes.length; i++) {
    if (!/\bMATRICULE\b/.test(lignes[i])) continue;
    for (const voisin of [lignes[i - 2], lignes[i - 1], lignes[i + 1], lignes[i + 2]]) {
      if (!voisin) continue;
      const civil = voisin.match(/\b(?:MONSIEUR|MADAME|MME|MLLE|MR\.?|M\.)[ \t]+([\p{L}\p{M}]+(?:[ \t]+[\p{L}\p{M}]+){0,3})/u);
      if (civil) {
        personnes.push(civil[1].replace(/[ \t]+/g, " ").trim());
        continue;
      }
      const m = voisin.match(/^([\p{L}\p{M}][\p{L}\p{M} .’'-]{2,60})$/u);
      if (m && !/^(PERIODE|PAIE|NET|BRUT|EMPLOYEUR|SOCIETE|BULLETIN|MATRICULE|M\.?|MME|MLLE)/.test(m[1])) {
        personnes.push(m[1].trim());
      }
    }
  }
  const prenoms = source.match(/^PRENOMS?\s*[:\-]\s*([\p{L}\p{M} .’'-]+)$/imu)?.[1];
  // Dédupliquer sans casse (OCR vs natif).
  const parClef = new Map<string, string>();
  for (const p of personnes) {
    const propre = p.replace(/\s+/g, " ").trim();
    const cle = jetonsNom(propre);
    if (cle && !parClef.has(cle)) parClef.set(cle, propre);
  }
  if (parClef.size !== 1) return null;
  const unique = [...parClef.values()][0];
  // Remapper vers la casse d’origine si une ligne brute contient les mêmes jetons nom.
  const jetons = jetonsNom(unique);
  const brut = lignesBrutes.split(/\n/).map((l) => l.trim()).find((l) => {
    const j = jetonsNom(l);
    return j === jetons || j.endsWith(jetons) || j.includes(jetons);
  });
  let affiche = unique;
  if (brut) {
    const apresLabel = brut.replace(/^(?:Nom(?: et pr[eé]noms?)?|Salari[eé]|Titulaire|Assur[eé]|B[eé]n[eé]ficiaire|Monsieur|Madame|Mademoiselle|M(?:me|elle|r)?\.?|Mme|Mlle)\s*[:\-]?\s*/iu, "").trim();
    if (jetonsNom(apresLabel) === jetons) affiche = apresLabel;
  }
  return prenoms && !normaliser(affiche).includes(normaliser(prenoms))
    ? `${affiche} ${prenoms}`.trim()
    : affiche;
}

function lireRfr(source: string): number | null {
  const direct = montant(source, "REVENU FISCAL DE REFERENCE")
    ?? montant(source, "REVENU FISCAL DE REF(?:ERENCE)?")
    ?? montantVoisin(source, /REVENU\s+FISCAL\s+DE\s+REF/);
  if (direct != null) return direct;
  // OCR fragmenté : REVENU FISCAL … puis REFERENCE … puis montant.
  const lignes = source.split(/\n/);
  for (let i = 0; i < lignes.length; i++) {
    const bloc = [lignes[i], lignes[i + 1] ?? "", lignes[i + 2] ?? ""].join(" ");
    if (!/REVENU\s+FISCAL/.test(bloc) || !/REF(?:ERENCE)?/.test(bloc)) continue;
    const montants = [...bloc.matchAll(/((?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)[,.]\d{2}|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)/g)]
      .map((m) => parseMontantFr(m[1]))
      .filter((v): v is number => v != null && v >= 100_00);
    const uniques = [...new Set(montants)];
    if (uniques.length === 1) return uniques[0];
  }
  return null;
}

function lireAnneeFiscale(source: string): number | null {
  const annees = [
    ...source.matchAll(/^ANNEE (?:DES )?REVENUS[ :]*?(20\d{2})$/gm),
    ...source.matchAll(/\bAVIS\s+(?:D['’])?IMPOT[^\n]{0,40}\b(20\d{2})\b/g),
    ...source.matchAll(/\bREVENUS\s+(?:DE\s+L['’])?ANNEE\s+(20\d{2})\b/g),
    ...source.matchAll(/\bIMPOT\s+SUR\s+LES\s+REVENUS\s+(20\d{2})\b/g),
  ].map((m) => Number(m[1]));
  const uniques = [...new Set(annees.filter((a) => a >= 2000 && a <= 2100))];
  return uniques.length === 1 ? uniques[0] : null;
}

function lireNetImposable(source: string, typePiece?: TypePieceAnalyse): number | null {
  // Ne jamais emprunter le cumul annuel ou le montant du foyer au net mensuel.
  if (typePiece === "bulletin") {
    source = source.split("\n").map(l => /\b(CUMUL\w*|ANNUEL\w*|YTD)\b/.test(l) ? "|" : l).join("\n");
    const mensuels = [...source.matchAll(/^(?:DONT )?NET (?:IMPOSABLE|FISCAL)(?: MENSUEL)?\s*[:.]?\s*([\d ]+[,.]\d{2}) *(?:EUR|€)?$/gm)]
      .map(m => parseMontantFr(m[1]));
    if (mensuels.length) return new Set(mensuels).size === 1 ? mensuels[0] : null;
    if (source.includes("|")) return null;
  }
  const direct = montant(source, "NET IMPOSABLE(?: MENSUEL)?")
    ?? montant(source, "DONT NET IMPOSABLE")
    ?? (typePiece === "fiscal"
      ? montant(source, "REVENU(?: NET)? IMPOSABLE") ?? montant(source, "REVENUS? IMPOSABLES?")
      : null);
  if (direct != null) return direct;

  const ancres = typePiece === "fiscal"
    ? /\b(?:REVENU(?:\s+NET)?\s+IMPOSABLE|REVENUS?\s+IMPOSABLES?|(?:DONT\s+)?NET\s+IMPOSABLE(?:\s+MENSUEL)?)\b/
    : /\b(?:DONT\s+)?NET\s+IMPOSABLE(?:\s+MENSUEL)?\b/;
  // Avis : montants annuels — exclure les taux « 14 % » voisins.
  const minCentimes = typePiece === "fiscal" ? 1_000_00 : 100_00;
  const candidats: number[] = [];
  const lignes = source.split(/\n/);
  for (let i = 0; i < lignes.length; i++) {
    if (!ancres.test(lignes[i])) continue;
    // Même ligne après points de suite : « REVENU IMPOSABLE …… 38 900 »
    const memeLigne = lignes[i].match(
      /IMPOSABLE\s*[.…]{0,40}\s*((?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)(?:[,.]\d{2})?)/,
    );
    if (memeLigne && !/%/.test(lignes[i].slice(memeLigne.index ?? 0))) {
      const v = parseMontantFr(memeLigne[1]);
      if (v != null && v >= minCentimes) candidats.push(v);
    }
    const fenetre = [lignes[i], lignes[i + 1] ?? "", lignes[i + 2] ?? ""].join("\n");
    for (const m of fenetre.matchAll(/((?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)(?:[,.]\d{2})?)\s*%?/g)) {
      // Ignorer purement les pourcentages.
      if (/%/.test(m[0])) continue;
      const v = parseMontantFr(m[1]);
      if (v != null && v >= minCentimes) candidats.push(v);
    }
  }
  const uniques = [...new Set(candidats)];
  return uniques.length === 1 ? uniques[0] : null;
}

export type OptionsLecture = {
  /** Restreint motifRevueRevenu aux bulletins (M1). */
  typePiece?: TypePieceAnalyse;
};

/** Indique si le texte natif PDF suffit pour éviter un OCR forcé (M2). */
export function lectureNativeSuffisante(page: PageLue, texte: string): boolean {
  const nets = page.netAvantImpot != null || page.netVerse != null || page.netImposable != null;
  const fiscal = page.revenuFiscalReference != null || page.anneeFiscale != null || page.revenusGlobaux != null;
  const identiteOuBail = page.titulaire != null || page.loyerMensuel != null;
  const utile = texte.trim().length >= 24;
  if (!utile) return false;
  if (nets || fiscal) return true;
  if (page.titulaire && page.mois) return true;
  if (identiteOuBail && !/BULLETIN|PAIE|SALAIRE/i.test(texte)) return true;
  return false;
}

export function lireChamps(texte: string, page: number, methode: PageLue["methode"], options: OptionsLecture = {}): PageLue {
  const lignes = texte.split(/\r?\n/).map((ligne) => ligne.trim().replace(/\s+/g, " ")).join("\n");
  const source = normaliser(lignes);
  const nom = lireTitulaire(lignes, source);
  const type = options.typePiece;
  const estBulletin = type === "bulletin" || (type == null && /\b(?:BULLETIN|PAIE|SALAIRE\s+BRUT|NET\s+A\s+PAYER)\b/.test(source));
  const periodes = estBulletin || type == null ? lirePeriodes(source) : [];
  const mois = periodes.length === 1 ? periodes[0] : null;
  const netImposable = estBulletin || type === "fiscal" || !type ? lireNetImposable(source, type) : null;
  const cumulAnnuel = montant(source, "NET (?:IMPOSABLE|FISCAL) (?:ANNUEL|CUMULE)")
    ?? montant(source, "CUMUL(?: ANNUEL)?(?: NET(?: IMPOSABLE)?)?")
    ?? montantVoisin(source, /\bCUMUL(?:\s+ANNUEL)?(?:\s+NET(?:\s+IMPOSABLE)?)?\b/);
  const revenusGlobaux = montant(source, "REVENUS GLOBAUX")
    ?? montantVoisin(source, /\bREVENUS\s+GLOBAUX\b/);
  const rfr = lireRfr(source);
  const anneeFiscale = lireAnneeFiscale(source);
  // ENTREE seule (date d’embauche en en-tête) ne déclenche pas la revue.
  const motif = estBulletin && /\b(?:PRIMES?|COMMISSIONS?|13(?:E|EME)\s+MOIS|ABSENCES?|SORTIE|REGULARISATION|HEURES\s+SUPPLEMENTAIRES)\b/.test(source);

  const netAvant = montant(source, "NET A PAYER AVANT (?:IMPOT(?: SUR LE REVENU)?|PAS|IMP)")
    ?? montant(source, "NET AVANT IMPOT")
    ?? montantVoisin(source, /\bNET\s+(?:A\s+PAYER\s+)?AVANT\s+IMP(?:OT)?/);

  const champsManquants: string[] = [];
  if (type === "bulletin") {
    if (!mois) champsManquants.push("mois");
    if (!nom) champsManquants.push("titulaire");
    if (netImposable == null && netAvant == null) champsManquants.push("net");
  }
  if (type === "fiscal") {
    if (rfr == null) champsManquants.push("revenuFiscalReference");
    if (anneeFiscale == null) champsManquants.push("anneeFiscale");
    if (netImposable == null) champsManquants.push("netImposable");
  }

  return {
    page,
    methode,
    titulaire: nom,
    mois: estBulletin || type == null ? mois : null,
    netVerse: montant(source, "NET (?:A PAYER(?: AU SALARIE| APRES IMPOT(?: SUR LE REVENU)?)?|VERSE|PAYE)"),
    revenuFiscalReference: rfr,
    revenusGlobaux,
    anneeFiscale,
    motifRevueRevenu: motif,
    netAvantImpot: netAvant,
    netImposable,
    cumulAnnuel,
    champsManquants: champsManquants.length ? champsManquants : undefined,
  };
}

export function controlesDossier(lot: LotLu) {
  const pages = lot.fichiers.flatMap(f => f.pages.map(p => ({ f, p })));
  const alertes: { motif: string; fichier: string; page: number; nom: string }[] = [];
  for (const {f,p} of pages) {
    const signaler = (motif: string) => alertes.push({motif, fichier:f.id, page:p.page, nom:f.nom});
    if (f.statutLecture === "manuel") signaler("Lecture manuelle nécessaire");
    if (p.doubleLecture) {
      const divergences = p.doubleLecture.champs.filter(c => c.statut === "desaccord" || c.statut === "ia_seule");
      if (divergences.length) signaler("Lecture à confirmer · " + divergences.map(c => c.champ).join(", "));
      if (["indisponible", "illisible", "schema_invalide"].includes(p.doubleLecture.iaEtat)) {
        signaler("Seconde lecture indisponible ou inexploitable");
      }
    }
    const role = f.personneRole ?? "emprunteur";
    const attendu = role === "commun" ? null : role === "coemprunteur" ? lot.nomCoemprunteur : lot.nom;
    if (attendu && p.titulaire && titulaire(p, attendu) !== "Concorde") {
      signaler("Titulaire différent de " + attendu);
      continue;
    }
    if (f.type !== "bulletin") continue;
    if (!attendu || !p.titulaire || !p.mois) {
      signaler("Titulaire ou période à préciser");
      continue;
    }
    if (p.netImposable != null && titulaire(p,attendu) === "Concorde" &&
      pages.some(x => x.f.type === "bulletin" && (x.f.personneRole ?? "emprunteur") === role
        && x.p.mois === p.mois && titulaire(x.p,attendu) === "Concorde"
        && x.p.netImposable != null && x.p.netImposable !== p.netImposable)) {
      signaler("Nets imposables différents pour " + attendu + " · " + p.mois + ". Comparer les bulletins avant de retenir un montant.");
    }
    if (p.motifRevueRevenu) signaler("Prime ou variation du bulletin à examiner");
    if (p.netImposable == null && p.netAvantImpot == null) signaler("Net non déterminé");
    if (p.netVerse == null) continue;
    const virements = pages.filter(x => x.f.type === "releve" && x.f.personneRole === role
      && titulaire(x.p, attendu) === "Concorde").flatMap(x => x.p.operations ?? [])
      .filter(op => op.nature === "Salaire possible" && op.date?.slice(0,7) === p.mois && op.centimes != null);
    if (virements.length === 1 && virements[0].centimes !== p.netVerse) {
      signaler("Net versé et virement du même mois différents pour " + attendu);
    }
    if (virements.length > 1) signaler("Plusieurs virements possibles pour " + attendu);
  }
  return alertes;
}
