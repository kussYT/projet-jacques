/**
 * Extraction champs compromis (fixtures + prose notariale scannée).
 */

export type ChampCompromis =
  | "bien"
  | "adresse"
  | "parcelle"
  | "vendeurs"
  | "acheteurs"
  | "notaire"
  | "annexes"
  | "prix";

export type ValeurCompromis = {
  champ: ChampCompromis;
  valeur: string | null;
  page: number | null;
  citation: string | null;
  illisible: boolean;
};

export const libellesCompromis: Record<ChampCompromis, string> = {
  bien: "Bien",
  adresse: "Adresse",
  parcelle: "Parcelle / cadastre",
  vendeurs: "Vendeurs",
  acheteurs: "Acheteurs",
  notaire: "Notaire",
  annexes: "Annexes",
  prix: "Prix",
};

const normaliser = (texte: string) =>
  texte.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase();

function capturer(source: string, libelle: string): string | null {
  const re = new RegExp(`^${libelle}\\s*:\\s*(.+)$`, "imu");
  const m = source.match(re);
  const v = m?.[1]?.trim() ?? null;
  if (!v) return null;
  if (/^\[?\s*ILLISIBLE/i.test(v) || /\?{2,}/.test(v)) return null;
  return v;
}

/** Capture prose : « désigné comme suit : … » / « situé … » etc. */
function capturerProse(source: string, motifs: RegExp[]): string | null {
  for (const re of motifs) {
    const m = source.match(re);
    const v = m?.[1]?.trim();
    if (v && v.length >= 3 && !/ILLISIBLE|\?{2,}/i.test(v)) {
      return v.replace(/\s+/g, " ").slice(0, 240);
    }
  }
  return null;
}

function capturerPrix(source: string): string | null {
  const motifs = [
    /\bPRIX(?:\s+DE\s+VENTE)?\s*(?:EST\s+FIXE\s+A|FIXE\s+A|DE|:)?\s*((?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)(?:[,.]\d{2})?)/,
    /\b((?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[,.]\d{2})?)\s*(?:€|EUR|EUROS)\b/,
  ];
  const candidats: string[] = [];
  for (const re of motifs) {
    for (const m of source.matchAll(new RegExp(re.source, "gi"))) {
      if (m[1]) {
        const normalise = m[1].replace(/\s+/g, " ").replace(/\s*(?:€|EUR|EUROS)\s*$/i, "").trim();
        if (normalise) candidats.push(normalise);
      }
    }
  }
  const uniques = [...new Set(candidats)];
  return uniques.length === 1 ? uniques[0] : null;
}

export function lireCompromis(texte: string, page: number): ValeurCompromis[] {
  const lignes = texte.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const bloc = lignes.join("\n");
  const source = normaliser(bloc);

  const defs: {
    champ: ChampCompromis;
    labels: string[];
    citation: string;
    prose?: RegExp[];
  }[] = [
    {
      champ: "bien",
      labels: ["BIEN", "TYPE DE BIEN"],
      citation: "Bien",
      prose: [
        /\b(?:APPARTMENT|APPARTEMENT|MAISON|LOCAL|IMMEUBLE|BIEN\s+IMMOBILIER)\b([^\n.]{0,80})/i,
        /\bDESIGNE(?:E)?\s+COMME\s+SUIT\s*[:\-]?\s*([^\n]{5,120})/i,
      ],
    },
    {
      champ: "adresse",
      labels: ["ADRESSE", "ADRESSE DU BIEN"],
      citation: "Adresse",
      prose: [
        /\bSITUE(?:E)?\s+(?:AU|A)\s+([^\n]{8,160})/i,
        /\bADRESSE\s*(?:DU\s+BIEN)?\s*[:\-]?\s*([^\n]{8,160})/i,
      ],
    },
    {
      champ: "parcelle",
      labels: ["PARCELLE", "CADASTRE", "REFERENCE CADASTRALE"],
      citation: "Parcelle",
      prose: [
        /\b(?:SECTION|PARCELLE|CADASTRE|REFERENCE\s+CADASTRALE)\s*[:\-]?\s*([A-Z0-9 \-\/]{2,40})/i,
      ],
    },
    {
      champ: "vendeurs",
      labels: ["VENDEUR(?:S)?"],
      citation: "Vendeurs",
      prose: [/\bVENDEUR(?:S)?\s*[:\-]?\s*([^\n]{3,160})/i],
    },
    {
      champ: "acheteurs",
      labels: ["ACHETEUR(?:S)?"],
      citation: "Acheteurs",
      prose: [/\bACHETEUR(?:S)?\s*[:\-]?\s*([^\n]{3,160})/i],
    },
    {
      champ: "notaire",
      labels: ["NOTAIRE"],
      citation: "Notaire",
      prose: [/\b(?:MAITRE|ME)\s+([A-Z][\p{L}\p{M} .’'-]{2,60})\b/iu],
    },
    {
      champ: "annexes",
      labels: ["ANNEXES?", "PIECES ANNEXES"],
      citation: "Annexes",
      prose: [/\b(?:ANNEXES?|PIECES\s+ANNEXES)\s*[:\-]?\s*([^\n]{3,160})/i],
    },
  ];

  const champs = defs.map(({ champ, labels, citation, prose }) => {
    let valeur: string | null = null;
    for (const label of labels) {
      valeur = capturer(bloc, label) ?? capturer(source, label);
      if (valeur) break;
    }
    if (!valeur && prose) valeur = capturerProse(bloc, prose) ?? capturerProse(source, prose);
    const ligneBrute = lignes.find((l) =>
      labels.some((lab) => new RegExp(`^${lab}\\s*:`, "iu").test(l) || new RegExp(`^${lab}\\s*:`, "iu").test(normaliser(l))),
    );
    const illisible = Boolean(
      ligneBrute && (/illisibl/i.test(ligneBrute) || /\?{2,}/.test(ligneBrute) || /\[.*?\]/.test(ligneBrute)),
    );
    return {
      champ,
      valeur: illisible ? null : valeur,
      page: valeur || illisible ? page : null,
      citation: valeur || illisible ? citation : null,
      illisible,
    };
  });

  const prix = capturerPrix(source) ?? capturer(bloc, "PRIX") ?? capturer(bloc, "PRIX DE VENTE");
  champs.push({
    champ: "prix",
    valeur: prix,
    page: prix ? page : null,
    citation: prix ? "Prix" : null,
    illisible: false,
  });

  return champs;
}
