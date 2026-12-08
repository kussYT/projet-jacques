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
