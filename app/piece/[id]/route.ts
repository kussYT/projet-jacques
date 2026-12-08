import { reponseRefusDemo, verifierAccesDemo } from "@/lib/acces-demo";
import { acteurDepuisRequete, dossierParId, refuserPieceSiBesoin } from "@/lib/acces-pieces";
import { database } from "@/lib/db";
import { bulletinDemo, euros } from "@/lib/estimation";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const refus = verifierAccesDemo(request.headers.get("authorization"));
  if (refus) return reponseRefusDemo(refus);
  const { id } = await params;
  const acteur = acteurDepuisRequete(request);
  const meta = await dossierParId(id);
  if (!meta) return new Response(null, { status: 404 });
  const bloque = refuserPieceSiBesoin(acteur, meta);
  if (bloque) return bloque;

  const requete = new URL(request.url).searchParams;
  const bulletin = requete.has("bulletin");
  const categorie = requete.get("categorie");
  const db = await database();
  const { rows } = categorie !== null && !bulletin
    ? await db.query(
      "SELECT contenu AS fichier, media_type AS type_fichier FROM justificatifs WHERE dossier_id::text = $1 AND categorie = $2",
      [id, categorie],
    )
    : await db.query("SELECT fichier, type_fichier, bulletin_demo FROM dossiers WHERE id::text = $1", [id]);
  const piece = rows[0];
  if (bulletin && piece?.bulletin_demo) {
    return new Response(`<!doctype html><html lang="fr"><meta charset="utf-8"><title>Bulletin fictif</title>
      <main style="font:1.2rem system-ui;max-width:640px;margin:4rem auto;padding:1rem">
        <h1>Bulletin fictif</h1><p>Document de démonstration · Page 1</p>
        <p>Période — ${bulletinDemo.periode}</p><p>Net à payer — <strong>${euros.format(bulletinDemo.revenu)}</strong></p>
      </main></html>`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  }
  if (!piece?.fichier || bulletin) return new Response(null, { status: 404 });
  const media = String(piece.type_fichier || "application/octet-stream");
  const previsualisable = media === "application/pdf" || media.startsWith("image/");
  return new Response(new Uint8Array(piece.fichier), {
    headers: {
      "Content-Type": media,
      "Content-Disposition": previsualisable ? "inline" : "attachment",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox",
      "Cache-Control": "no-store",
    },
  });
}
