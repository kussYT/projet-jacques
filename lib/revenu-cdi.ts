import { titulaire, type LotLu } from "./lecture-dossier";

export function proposerRevenuCDI(
  lot: LotLu,
  moisDepot: string,
  options: { role?: "emprunteur" | "coemprunteur"; nom?: string } = {},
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
    const net = source?.page.netImposable ?? source?.page.netAvantImpot ?? null;
    const motif = correspondances.length === 0 ? "Bulletin manquant"
      : !source ? "Plusieurs pages pour ce mois"
      : titulaire(source.page, nom) !== "Concorde" ? "Titulaire à vérifier"
      : net == null || !Number.isSafeInteger(net) || net <= 0 ? "Net imposable / avant impôt à vérifier"
      : source.page.motifRevueRevenu ? "Prime, variable ou période atypique à vérifier"
      : null;
    return { periode, source, net, motif };
  });
  const aVerifier = bulletins.some(({ page }) => !page.mois)
    || lignes.some(({ motif }) => motif !== null);
  return {
    lignes,
    moyenne: aVerifier ? null : Math.round(lignes.reduce((total, { net }) => total + (net ?? 0), 0) / 3),
  };
}
