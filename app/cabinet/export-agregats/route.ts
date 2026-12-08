import { reponseRefusDemo, verifierAccesDemo } from "@/lib/acces-demo";
import { acteurDepuisEnteteCookie } from "@/lib/acteur-demo";
import { agregatsCabinet } from "@/lib/cabinets";

export async function GET(request: Request) {
  const refus = verifierAccesDemo(request.headers.get("authorization"));
  if (refus) return reponseRefusDemo(refus);

  const acteur = acteurDepuisEnteteCookie(request.headers.get("cookie"));
  if (acteur.role !== "responsable" || !acteur.cabinetId || acteur.revoque) {
    return Response.json({ erreur: "Agrégats réservés au responsable cabinet." }, { status: 403 });
  }

  const data = await agregatsCabinet(acteur.cabinetId);
  return new Response(JSON.stringify({
    cabinetId: acteur.cabinetId,
    exporteLe: new Date().toISOString(),
    note: "Agrégats sans contenu de pièces (JACQ-50).",
    ...data,
  }, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="agregats-${acteur.cabinetId}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
