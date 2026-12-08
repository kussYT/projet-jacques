import { reponseRefusDemo, verifierAccesDemo } from "@/lib/acces-demo";
import { acteurDepuisEnteteCookie } from "@/lib/acteur-demo";
import { peut } from "@/lib/cabinets";
import { dossierParId } from "@/lib/acces-pieces";
import { exporterJournalCsv, lireJournal } from "@/lib/journal";

export async function GET(request: Request) {
  const refus = verifierAccesDemo(request.headers.get("authorization"));
  if (refus) return reponseRefusDemo(refus);

  const dossierId = new URL(request.url).searchParams.get("dossier") ?? "";
  if (!/^[\da-f-]{36}$/i.test(dossierId)) {
    return Response.json({ erreur: "Dossier invalide." }, { status: 400 });
  }

  const acteur = acteurDepuisEnteteCookie(request.headers.get("cookie"));
  const meta = await dossierParId(dossierId);
  if (!meta) return Response.json({ erreur: "Introuvable." }, { status: 404 });
  const cabinetId = meta.cabinet_id || meta.cabinet_destinataire;
  if (!peut(acteur, "exporter_journal", { cabinetId, agenceId: meta.agence_id })
    && !(acteur.role === "agence" && peut(acteur, "lire_dossier", { cabinetId, agenceId: meta.agence_id }))) {
    return Response.json({ erreur: "Export journal non autorisé." }, { status: 403 });
  }

  const entrees = await lireJournal(dossierId, acteur.role);
  const csv = exporterJournalCsv(entrees);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="journal-${dossierId.slice(0, 8)}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
