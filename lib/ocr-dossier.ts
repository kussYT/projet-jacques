import { createCanvas } from "@napi-rs/canvas";
import { createWorker, type Worker } from "tesseract.js";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { lireBail } from "./lecture-bail";
import { lireCompromis } from "./compromis";
import { lireIdentite } from "./lecture-identite";
import { lirePieceDiverse } from "./lecture-pieces-diverses";
import {
  lectureNativeSuffisante,
  lireChamps,
  maxPagesLot,
  type PageLue,
  type TypePieceAnalyse,
} from "./lecture-dossier";

export { maxPagesLot };

const localRequire = createRequire(join(process.cwd(), "package.json"));

function fusionnerPages(natif: PageLue, ocr: PageLue): PageLue {
  return {
    ...ocr,
    titulaire: natif.titulaire ?? ocr.titulaire,
    mois: natif.mois ?? ocr.mois,
    netVerse: natif.netVerse ?? ocr.netVerse,
    netAvantImpot: natif.netAvantImpot ?? ocr.netAvantImpot,
    netImposable: natif.netImposable ?? ocr.netImposable,
    cumulAnnuel: natif.cumulAnnuel ?? ocr.cumulAnnuel,
    revenuFiscalReference: natif.revenuFiscalReference ?? ocr.revenuFiscalReference,
    revenusGlobaux: natif.revenusGlobaux ?? ocr.revenusGlobaux,
    anneeFiscale: natif.anneeFiscale ?? ocr.anneeFiscale,
    loyerMensuel: natif.loyerMensuel ?? ocr.loyerMensuel,
    chargesLocatives: natif.chargesLocatives ?? ocr.chargesLocatives,
    dureeBail: natif.dureeBail ?? ocr.dureeBail,
    prixAcquisition: natif.prixAcquisition ?? ocr.prixAcquisition,
    suggestionRole: natif.suggestionRole ?? ocr.suggestionRole,
    motifRevueRevenu: natif.motifRevueRevenu || ocr.motifRevueRevenu,
    champsManquants: (() => {
      const manquants = new Set([...(natif.champsManquants ?? []), ...(ocr.champsManquants ?? [])]);
      // Retirer les champs désormais lus.
      if (natif.titulaire ?? ocr.titulaire) manquants.delete("titulaire");
      if (natif.mois ?? ocr.mois) manquants.delete("mois");
      if ((natif.netImposable ?? ocr.netImposable) != null
        || (natif.netAvantImpot ?? ocr.netAvantImpot) != null) manquants.delete("net");
      if ((natif.revenuFiscalReference ?? ocr.revenuFiscalReference) != null) {
        manquants.delete("revenuFiscalReference");
      }
      if ((natif.anneeFiscale ?? ocr.anneeFiscale) != null) manquants.delete("anneeFiscale");
      if ((natif.loyerMensuel ?? ocr.loyerMensuel) != null) manquants.delete("loyerMensuel");
      return manquants.size ? [...manquants] : undefined;
    })(),
  };
}

function lireSelonType(type: TypePieceAnalyse | undefined, texte: string, page: number, methode: PageLue["methode"]): PageLue {
  if (type === "bail") return lireBail(texte, page, methode);
  if (type === "identite") return lireIdentite(texte, page, methode);
  if (type === "compromis") {
    const base = lireChamps(texte, page, methode, { typePiece: "compromis" });
    const champs = lireCompromis(texte, page);
    const prix = champs.find((c) => c.champ === "prix")?.valeur ?? null;
    const parties = champs.find((c) => c.champ === "acheteurs")?.valeur
      ?? champs.find((c) => c.champ === "vendeurs")?.valeur
      ?? null;
    const manquants = champs.filter((c) => !c.valeur && !c.illisible).map((c) => c.champ);
    return {
      ...base,
      titulaire: base.titulaire ?? parties,
      prixAcquisition: prix && /\d/.test(prix)
        ? Number(prix.replace(/\s|[,.]/g, "").replace(/[^\d]/g, "")) || null
        : null,
      champsManquants: manquants.length ? manquants : base.champsManquants,
    };
  }
  const diverse = type ? lirePieceDiverse(type, texte, page, methode) : null;
  if (diverse) return diverse;
  return lireChamps(texte, page, methode, { typePiece: type });
}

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
    async lire(
      contenu: Buffer,
      mediaType: string,
      pagesRestantes: number,
      releverTexte?: (numero: number, texte: string) => void,
      typePiece?: TypePieceAnalyse,
    ): Promise<PageLue[]> {
      if (pagesRestantes < 1) throw new Error("Limite de pages dépassée.");
      if (mediaType !== "application/pdf") {
        const texte = await ocr(contenu);
        releverTexte?.(1, texte);
        return [lireSelonType(typePiece, texte, 1, "OCR")];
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
          const natif = lireSelonType(typePiece, texte, numero, "PDF");
          if (lectureNativeSuffisante(natif, texte)) {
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
            const relecture = lireSelonType(typePiece, texteOCR, numero, "OCR");
            resultat.push(fusionnerPages(natif, relecture));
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
