/**
 * Prétraitement OCR multi-passes (rotation, contraste, seuillage, zones).
 * Déterministe — pas de modèle vision externe.
 */
import sharp from "sharp";

export type VarianteOcr = "plein" | "contraste" | "seuil" | "bande_bas" | "bande_haut";

const LIMIT = 24_000_000;

async function base(image: Buffer) {
  return sharp(image, { limitInputPixels: LIMIT }).rotate();
}

/** Prépare plusieurs variantes d’image pour Tesseract. */
export async function variantesImage(image: Buffer, options: {
  typePiece?: string;
  maxVariantes?: number;
} = {}): Promise<{ nom: VarianteOcr; buffer: Buffer }[]> {
  const img = await base(image);
  const meta = await img.metadata();
  const w = meta.width ?? 0;
  const h = meta.height ?? 0;
  if (w < 8 || h < 8) {
    return [{ nom: "plein", buffer: await img.png().toBuffer() }];
  }

  const type = options.typePiece;
  const prioritaires: VarianteOcr[] =
    type === "identite" ? ["contraste", "seuil", "bande_bas", "plein", "bande_haut"]
    : type === "bail" || type === "fiscal" ? ["contraste", "plein", "seuil"]
    : type === "cadastre" || type === "plan" ? ["plein", "contraste", "bande_haut"]
    : type === "caf" || type === "livret" ? ["contraste", "plein", "seuil", "bande_haut"]
    : ["contraste", "plein", "seuil"];

  const max = options.maxVariantes ?? (type === "identite" ? 5 : 3);
  const choisis = prioritaires.slice(0, max);
  const out: { nom: VarianteOcr; buffer: Buffer }[] = [];

  for (const nom of choisis) {
    let pipeline = await base(image);
    if (nom === "bande_bas") {
      const top = Math.floor(h * 0.52);
      pipeline = pipeline.extract({ left: 0, top, width: w, height: Math.max(8, h - top) });
    } else if (nom === "bande_haut") {
      pipeline = pipeline.extract({ left: 0, top: 0, width: w, height: Math.max(8, Math.floor(h * 0.48)) });
    }

    if (nom === "plein") {
      out.push({
        nom,
        buffer: await pipeline.resize({ width: 2400, height: 2800, fit: "inside", withoutEnlargement: false }).png().toBuffer(),
      });
    } else if (nom === "contraste") {
      out.push({
        nom,
        buffer: await pipeline
          .resize({ width: 2600, height: 3000, fit: "inside", withoutEnlargement: false })
          .normalize()
          .linear(1.35, -(128 * 0.35))
          .sharpen()
          .greyscale()
          .png()
          .toBuffer(),
      });
    } else if (nom === "seuil") {
      out.push({
        nom,
        buffer: await pipeline
          .resize({ width: 2600, height: 3000, fit: "inside", withoutEnlargement: false })
          .greyscale()
          .normalize()
          .threshold(155)
          .png()
          .toBuffer(),
      });
    } else {
      // bandes : contraste léger
      out.push({
        nom,
        buffer: await pipeline
          .resize({ width: 2800, fit: "inside", withoutEnlargement: false })
          .normalize()
          .sharpen()
          .greyscale()
          .png()
          .toBuffer(),
      });
    }
  }
  return out;
}

/** Fusionne plusieurs textes OCR en conservant l’ordre et en dédupliquant les lignes proches. */
export function fusionnerTextesOcr(textes: string[]): string {
  const vus = new Set<string>();
  const lignes: string[] = [];
  for (const texte of textes) {
    for (const brute of texte.split(/\r?\n/)) {
      const ligne = brute.trim().replace(/\s+/g, " ");
      if (ligne.length < 2) continue;
      const cle = ligne.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase();
      if (vus.has(cle)) continue;
      vus.add(cle);
      lignes.push(ligne);
    }
  }
  return lignes.join("\n");
}

const SIGNATURES: { type: string; re: RegExp }[] = [
  { type: "identite", re: /\b(?:CARTE\s+NATIONALE|REPUBLIQUE\s+FRANCAISE|IDFRA|DOCUMENT\s+DE\s+VOYAGE)\b/ },
  { type: "caf", re: /\b(?:CAF|ALLOCATIONS?\s+FAMILIALES?|ALLOCATAIRE)\b/ },
  { type: "livret", re: /\bLIVRET\s+DE\s+FAMILLE\b|\bEPOUX\b.*\bEPOUSE\b/ },
  { type: "fiscal", re: /\b(?:AVIS\s+(?:D['’])?IMPOT|REVENU\s+FISCAL\s+DE\s+REF|IMPOT\s+SUR\s+LES\s+REVENUS)\b/ },
  { type: "bail", re: /\b(?:CONTRAT\s+DE\s+LOCATION|BAILLEUR|LOCATAIRE|LOYER\s+MENSUEL)\b/ },
  { type: "compromis", re: /\b(?:COMPROMIS\s+DE\s+VENTE|PROMESSE\s+DE\s+VENTE)\b/ },
  { type: "cadastre", re: /\b(?:CADASTRE|SECTION\s+[A-Z]|PLAN\s+CADASTRAL)\b/ },
  { type: "bulletin", re: /\b(?:BULLETIN\s+DE\s+(?:PAIE|SALAIRE)|NET\s+A\s+PAYER\s+AVANT)\b/ },
];

/** Suggestion de type à partir du texte OCR (aide UI, non contraignante). */
export function detecterTypeDocument(texte: string): string | null {
  const source = texte.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase();
  const hits = SIGNATURES.filter(({ re }) => re.test(source)).map(({ type }) => type);
  const uniques = [...new Set(hits)];
  return uniques.length === 1 ? uniques[0] : null;
}
