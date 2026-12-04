import { createCanvas } from "@napi-rs/canvas";
import { createWorker, type Worker } from "tesseract.js";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { lireChamps, type PageLue } from "./lecture-dossier";

const localRequire = createRequire(join(process.cwd(), "package.json"));
export const maxPagesLot = 18;

export function lecteurDossier() {
  let worker: Promise<Worker> | undefined;

  async function ocr(image: Buffer) {
    const langPath = join(dirname(localRequire.resolve("@tesseract.js-data/fra/package.json")), "4.0.0_best_int");
    worker ??= createWorker("fra", 1, { langPath, cacheMethod: "none" });
    const limite = sharp(image, { limitInputPixels: 24_000_000 }).rotate()
      .resize({ width: 2200, height: 2400, fit: "inside", withoutEnlargement: true }).png();
    return (await (await worker).recognize(await limite.toBuffer())).data.text;
  }

  return {
    async lire(contenu: Buffer, type: string, pagesRestantes: number, releverTexte?: (numero: number, texte: string) => void): Promise<PageLue[]> {
      if (pagesRestantes < 1) throw new Error("Limite de pages dépassée.");
      if (type !== "application/pdf") {
        const texte = await ocr(contenu);
        releverTexte?.(1, texte);
        return [lireChamps(texte, 1, "OCR")];
      }
      const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
      const chargement = getDocument({ data: new Uint8Array(contenu) });
      try {
        const pdf = await chargement.promise;
        if (pdf.numPages > pagesRestantes) throw new Error("Limite de pages dépassée.");
        const resultat = [];
        for (let numero = 1; numero <= pdf.numPages; numero++) {
          const page = await pdf.getPage(numero);
          const texte = (await page.getTextContent()).items.map((item) =>
            "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "",
          ).join("");
          const natif = lireChamps(texte, numero, "PDF");
          if (natif.titulaire && (natif.mois || !/BULLETIN/i.test(texte)) && (natif.netVerse !== null || !/PAIE|SALAIRE/i.test(texte))) {
            releverTexte?.(numero, texte);
            resultat.push(natif);
          } else {
            const base = page.getViewport({ scale: 1 });
            const vue = page.getViewport({ scale: Math.min(2200 / Math.max(base.width, base.height), 3) });
            const toile = createCanvas(Math.ceil(vue.width), Math.ceil(vue.height));
            await page.render({
              canvas: toile as unknown as HTMLCanvasElement,
              canvasContext: toile.getContext("2d") as unknown as CanvasRenderingContext2D,
              viewport: vue,
            }).promise;
            const texteOCR = await ocr(toile.toBuffer("image/png"));
            releverTexte?.(numero, texteOCR.trim() ? texteOCR : texte);
            const relecture = lireChamps(texteOCR, numero, "OCR");
            resultat.push({
              ...relecture,
              titulaire: natif.titulaire ?? relecture.titulaire,
              mois: natif.mois ?? relecture.mois,
              netVerse: natif.netVerse ?? relecture.netVerse,
              netAvantImpot: natif.netAvantImpot ?? relecture.netAvantImpot,
              revenuFiscalReference: natif.revenuFiscalReference ?? relecture.revenuFiscalReference,
              anneeFiscale: natif.anneeFiscale ?? relecture.anneeFiscale,
            });
          }
          page.cleanup();
        }
        return resultat;
      } finally {
        await chargement.destroy();
      }
    },
    async fermer() {
      if (worker) await (await worker).terminate();
    },
  };
}
