import { DeclarationAuLieuAvis, estDeclaration2042 } from "./declaration";
import { createCanvas } from "@napi-rs/canvas";
import { createWorker, type Worker } from "tesseract.js";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { lireBail } from "./lecture-bail";
import { lireCompromis } from "./compromis";
import { lireIdentite } from "./lecture-identite";
import { lirePieceDiverse } from "./lecture-pieces-diverses";
import { detecterTypeDocument, fusionnerTextesOcr, variantesImage } from "./ocr-pretraitement";
import {
  lectureNativeSuffisante,
  lireChamps,
  maxPagesLot,
  type PageLue,
  type TypePieceAnalyse,
} from "./lecture-dossier";

export { maxPagesLot, detecterTypeDocument };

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

function pageUtile(page: PageLue, type?: TypePieceAnalyse): boolean {
  if (type === "identite" || type === "caf" || type === "livret") return Boolean(page.titulaire);
  if (type === "bail") return page.loyerMensuel != null || Boolean(page.titulaire);
  if (type === "fiscal") {
    return page.revenuFiscalReference != null || page.anneeFiscale != null || page.netImposable != null;
  }
  if (type === "cadastre" || type === "plan") return Boolean(page.titulaire);
  if (type === "bulletin") return Boolean(page.mois && page.titulaire) || page.netAvantImpot != null;
  return Boolean(page.titulaire) || page.netAvantImpot != null || page.loyerMensuel != null;
}

function lireSelonType(type: TypePieceAnalyse | undefined, texte: string, page: number, methode: PageLue["methode"]): PageLue {
  const typeEffectif = type ?? (detecterTypeDocument(texte) as TypePieceAnalyse | null) ?? undefined;
  if (page === 1 && typeEffectif === "fiscal" && estDeclaration2042(texte)) throw new DeclarationAuLieuAvis();
  if (typeEffectif === "bail") return lireBail(texte, page, methode);
  if (typeEffectif === "identite") return lireIdentite(texte, page, methode);
  if (typeEffectif === "compromis") {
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
  const diverse = typeEffectif ? lirePieceDiverse(typeEffectif, texte, page, methode) : null;
  if (diverse) return diverse;
  return lireChamps(texte, page, methode, { typePiece: typeEffectif ?? type });
}

export function lecteurDossier() {
  let worker: Promise<Worker> | undefined;

  async function ocrImage(image: Buffer, typePiece?: TypePieceAnalyse): Promise<string> {
    const langPath = join(dirname(localRequire.resolve("@tesseract.js-data/fra/package.json")), "4.0.0_best_int");
    worker ??= createWorker("fra", 1, { langPath, cacheMethod: "none" });
    const variantes = await variantesImage(image, { typePiece });
    const textes: string[] = [];
    for (const { buffer } of variantes) {
      const texte = (await (await worker).recognize(buffer)).data.text;
      if (texte.trim()) textes.push(texte);
      // Arrêt anticipé si une passe suffit déjà pour le type.
      if (textes.length >= 1 && typePiece) {
        const essai = lireSelonType(typePiece, fusionnerTextesOcr(textes), 1, "OCR");
        if (pageUtile(essai, typePiece) && textes.length >= 2) break;
      }
    }
    return fusionnerTextesOcr(textes);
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
        const texte = await ocrImage(contenu, typePiece);
        releverTexte?.(1, texte);
        return [lireSelonType(typePiece, texte, 1, "OCR")];
      }
      const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
      const chargement = getDocument({
        data: new Uint8Array(contenu),
        wasmUrl: process.cwd() + "/node_modules/pdfjs-dist/wasm/",
        standardFontDataUrl: process.cwd() + "/node_modules/pdfjs-dist/standard_fonts/",
      });
      try {
        const pdf = await chargement.promise;
        if (pdf.numPages > pagesRestantes) throw new Error("Limite de pages dépassée.");
        const resultat = [];
        for (let numero = 1; numero <= pdf.numPages; numero++) {
          const page = await pdf.getPage(numero);
          const texte = (await page.getTextContent()).items.map((item) =>
            "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "",
          ).join("");
          if (numero === 1 && typePiece === "fiscal" && estDeclaration2042(texte)) throw new DeclarationAuLieuAvis();
          const natif = lireSelonType(typePiece, texte, numero, "PDF");
          if (lectureNativeSuffisante(natif, texte) && pageUtile(natif, typePiece)) {
            releverTexte?.(numero, texte);
            resultat.push(natif);
          } else {
            const base = page.getViewport({ scale: 1 });
            const scale = Math.min(2600 / Math.max(base.width, base.height), 3.2);
            const vue = page.getViewport({ scale });
            const toile = createCanvas(Math.ceil(vue.width), Math.ceil(vue.height));
            await page.render({
              canvas: toile as unknown as HTMLCanvasElement,
              canvasContext: toile.getContext("2d") as unknown as CanvasRenderingContext2D,
              viewport: vue,
            }).promise;
            const texteOCR = await ocrImage(toile.toBuffer("image/png"), typePiece);
            const source = texteOCR.trim() ? texteOCR : texte;
            releverTexte?.(numero, source);
            const relecture = lireSelonType(typePiece, source, numero, "OCR");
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
