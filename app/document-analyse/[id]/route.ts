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
      const cible = new URL(request.url).searchParams.get("ligne");
      if (cible==="imposable" || cible==="avant") {
        // Une seule ligne horizontale identifiable, sans jamais surligner le cumul.
        const lignes = new Map<number,string[]>();
        for (const item of (await page.getTextContent()).items) {
          if (!("str" in item) || !item.str.trim()) continue;
          const [,y]=viewport.convertToViewportPoint(item.transform[4],item.transform[5]);
          const cle=Array.from(lignes.keys()).find(k=>Math.abs(k-y)<4)??y;
          lignes.set(cle,[...(lignes.get(cle)??[]),item.str]);
        }
        const motif=cible==="imposable"?/^net imposable\b/i:/^net (?:à payer )?avant imp[oô]t/i;
        const trouvees=Array.from(lignes).filter(([,mots])=>{
          const ligne=mots.join(" ").trim().replace(/\s+/g," ");
          return motif.test(ligne) && !/cumul|annuel/i.test(ligne);
        });
        if(trouvees.length===1 && viewport.rotation===0){
          const ctx=toile.getContext("2d");
          const y=trouvees[0][0];
          const h=Math.min(viewport.height*.033,viewport.scale*16);
          ctx.fillStyle="rgba(255,215,35,0.26)";
          ctx.strokeStyle="#f1bb00";
          ctx.lineWidth=2;
          ctx.fillRect(viewport.width*.04,y-h*.78,viewport.width*.92,h);
          ctx.strokeRect(viewport.width*.04,y-h*.78,viewport.width*.92,h);
        }
      }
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
