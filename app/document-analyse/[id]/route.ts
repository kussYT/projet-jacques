import { reponseRefusDemo, verifierAccesDemo } from "@/lib/acces-demo";
import { acteurDepuisRequete, dossierPourFichierAnalyse, refuserPieceSiBesoin } from "@/lib/acces-pieces";
import { database } from "@/lib/db";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const refus = verifierAccesDemo(request.headers.get("authorization"));
  if (refus) return reponseRefusDemo(refus);
  const { id } = await params;
  if (!/^[\da-f-]{36}$/i.test(id)) return new Response(null, { status: 404 });

  const meta = await dossierPourFichierAnalyse(id);
  if (!meta) return new Response(null, { status: 404 });
  const bloque = refuserPieceSiBesoin(acteurDepuisRequete(request), meta);
  if (bloque) return bloque;

  const db = await database();
  const { rows: [piece] } = await db.query(
    "SELECT contenu, media_type FROM fichiers_analyses WHERE id::text = $1", [id],
  );
  if (!piece) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(piece.contenu), { headers: {
    "Content-Type": piece.media_type, "Content-Disposition": "inline",
    "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox",
  } });
}
