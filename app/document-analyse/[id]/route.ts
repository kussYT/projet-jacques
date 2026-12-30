import { reponseRefusDemo, verifierAccesDemo } from "@/lib/acces-demo";
import { acteurDepuisRequete, dossierPourFichierAnalyse, refuserPieceSiBesoin } from "@/lib/acces-pieces";
import { database } from "@/lib/db";
import { choisirCorpsTelechargement } from "@/lib/formats-depot";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const refus = verifierAccesDemo(request.headers.get("authorization"));
  if (refus) return reponseRefusDemo(refus);
  const { id } = await params;
  if (!/^[\da-f-]{36}$/i.test(id)) return new Response(null, { status: 404 });

  const meta = await dossierPourFichierAnalyse(id);
  if (!meta) return new Response(null, { status: 404 });
  const bloque = refuserPieceSiBesoin(acteurDepuisRequete(request), meta);
  if (bloque) return bloque;

  const original = new URL(request.url).searchParams.has("original");
  const db = await database();
  const { rows: [piece] } = await db.query(
    `SELECT nom, contenu, media_type, contenu_lecture, media_type_lecture, statut_lecture
     FROM fichiers_analyses WHERE id::text = $1`, [id],
  );
  if (!piece) return new Response(null, { status: 404 });
  const choix = choisirCorpsTelechargement({
    original,
    contenu: piece.contenu,
    mediaType: piece.media_type,
    contenuLecture: piece.contenu_lecture,
    mediaLecture: piece.media_type_lecture,
  });
  const apercu = new URL(request.url).searchParams.get("apercu");
  if (apercu !== null && choix.media === "application/pdf") {
    if (!/^[1-9]\d{0,4}$/.test(apercu)) return new Response(null, { status: 400 });
    const { createCanvas } = await import("@napi-rs/canvas");
    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const chargement = getDocument({
      data: new Uint8Array(choix.corps),
      wasmUrl: process.cwd() + "/node_modules/pdfjs-dist/wasm/",
      standardFontDataUrl: process.cwd() + "/node_modules/pdfjs-dist/standard_fonts/",
    });
    try {
      const pdf = await chargement.promise;
      if (Number(apercu) > pdf.numPages) return new Response(null, { status: 404 });
      const page = await pdf.getPage(Number(apercu));
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(3, 1700 / Math.max(base.width, base.height)) });
      const toile = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      await page.render({
        canvas: toile as unknown as HTMLCanvasElement,
        canvasContext: toile.getContext("2d") as unknown as CanvasRenderingContext2D,
        viewport,
      }).promise;
      return new Response(new Uint8Array(toile.toBuffer("image/png")), {
        headers: { "Content-Type": "image/png", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
      });
    } catch {
      return new Response(null, { status: 422 });
    } finally {
      await chargement.destroy();
    }
  }
  const nom = String(piece.nom || "piece").replace(/"/g, "");
  return new Response(new Uint8Array(choix.corps), {
    headers: {
      "Content-Type": choix.media,
      "Content-Disposition": choix.previsualisable
        ? `inline; filename="${nom}"`
        : `attachment; filename="${nom}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox",
    },
  });
}
