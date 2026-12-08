import { titulaire, type LotLu } from "./lecture-dossier";
import type { RevueNet } from "./net-verifie";

export function proposerRevenuCDI(
  lot: LotLu,
  moisDepot: string,
  options: { role?: "emprunteur" | "coemprunteur"; nom?: string; revues?: RevueNet[] } = {},
) {
  const role = options.role ?? "emprunteur";
  const nom = options.nom ?? (role === "coemprunteur" ? lot.nomCoemprunteur ?? lot.nom : lot.nom);
  const mois = Array.from({ length: 3 }, (_, index) => {
    const date = new Date(`${moisDepot}-01T00:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() - index - 1);
    return date.toISOString().slice(0, 7);
  });
  const bulletins = lot.fichiers
    .filter((fichier) => fichier.type === "bulletin" && (fichier.personneRole ?? "emprunteur") === role)
    .flatMap((fichier) => fichier.pages.map((page) => ({ fichier, page })));
  const lignes = mois.map((periode) => {
    const correspondances = bulletins.filter(({ page }) => page.mois === periode);
    const source = correspondances.length === 1 ? correspondances[0] : null;
    const revue = source && options.revues
      ? options.revues.find((r) => r.fichier_id === source.fichier.id && r.page === source.page.page)
      : null;
    const net = revue?.montant_centimes
      ?? source?.page.netImposable
      ?? source?.page.netAvantImpot
      ?? null;
    const motif = correspondances.length === 0 ? "Bulletin manquant"
      : !source ? "Plusieurs pages pour ce mois"
      : titulaire(source.page, nom) !== "Concorde" ? "Titulaire à vérifier"
      : revue ? "Validé humain"
      : net == null || !Number.isSafeInteger(net) || net <= 0 ? "Net imposable / avant impôt à vérifier"
      : source.page.motifRevueRevenu ? "Prime, variable ou période atypique à vérifier"
      : null;
    return { periode, source, net, motif, valideHumain: !!revue };
  });
  const valides = lignes.filter((l) => l.valideHumain && l.net != null);
  if (valides.length > 0) {
    return {
      lignes,
      moyenne: Math.round(valides.reduce((total, { net }) => total + (net ?? 0), 0) / valides.length),
    };
  }
  const aVerifier = bulletins.some(({ page }) => !page.mois)
    || lignes.some(({ motif }) => motif !== null);
  return {
    lignes,
    moyenne: aVerifier ? null : Math.round(lignes.reduce((total, { net }) => total + (net ?? 0), 0) / 3),
  };
}
