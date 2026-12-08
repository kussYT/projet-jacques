/**
 * Extraction champs compromis fictif (JACQ-39) — preuve par champ / page.
 */

export type ChampCompromis =
  | "bien"
  | "adresse"
  | "parcelle"
  | "vendeurs"
  | "acheteurs"
  | "notaire"
  | "annexes";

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

export function lireCompromis(texte: string, page: number): ValeurCompromis[] {
  const lignes = texte.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const bloc = lignes.join("\n");
  const source = normaliser(bloc);

  const defs: { champ: ChampCompromis; labels: string[]; citation: string }[] = [
    { champ: "bien", labels: ["BIEN", "TYPE DE BIEN"], citation: "Bien" },
    { champ: "adresse", labels: ["ADRESSE", "ADRESSE DU BIEN"], citation: "Adresse" },
    { champ: "parcelle", labels: ["PARCELLE", "CADASTRE", "REFERENCE CADASTRALE"], citation: "Parcelle" },
    { champ: "vendeurs", labels: ["VENDEUR(?:S)?"], citation: "Vendeurs" },
    { champ: "acheteurs", labels: ["ACHETEUR(?:S)?"], citation: "Acheteurs" },
    { champ: "notaire", labels: ["NOTAIRE"], citation: "Notaire" },
    { champ: "annexes", labels: ["ANNEXES?", "PIECES ANNEXES"], citation: "Annexes" },
  ];

  return defs.map(({ champ, labels, citation }) => {
    let valeur: string | null = null;
    for (const label of labels) {
      valeur = capturer(bloc, label) ?? capturer(source, label);
      if (valeur) break;
    }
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
}
