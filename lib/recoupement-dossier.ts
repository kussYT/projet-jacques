/**
 * Recoupement inter-documents d’un même lot (JACQ-88).
 * Écarts visibles ; jamais d’invention ; la décision humaine reste hors de ce module.
 * Autonome pour node:test (pas d’import valeur local).
 */

import type { LotLu, PageLue, TypePieceAnalyse } from "./lecture-dossier";

export type EcartRecoupement = {
  cle: string;
  severite: "info" | "alerte";
  message: string;
  preuves: { fichierId: string; page: number; libelle: string }[];
};

function euroCentimes(centimes: number) {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(centimes / 100);
}

function jetons(nom: string) {
  return nom.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase()
    .match(/\p{L}+/gu)?.sort().join(" ") ?? "";
}

function nomsProches(a: string, b: string) {
  return jetons(a) === jetons(b);
}

function statutTitulaire(page: PageLue, attendu: string) {
  if (!page.titulaire) return "À vérifier";
  return jetons(page.titulaire) === jetons(attendu) ? "Concorde" : "Nom différent";
}

function pagesDe(lot: LotLu, types: TypePieceAnalyse[]) {
  return lot.fichiers
    .filter((f) => types.includes(f.type))
    .flatMap((fichier) => fichier.pages.map((page) => ({ fichier, page })));
}

function normaliserAdresse(a: string) {
  return a.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ").trim();
}

/**
 * Recoupe identité, nets, loyers, prix, adresses/dates signalés dans doubleLecture.
 */
export function recouperDossier(lot: LotLu): EcartRecoupement[] {
  const ecarts: EcartRecoupement[] = [];
  const nomLot = lot.nom?.trim() || "";

  const idPieces = pagesDe(lot, ["identite", "livret", "fiscal", "caf"]);
  const titulaires = idPieces
    .map(({ fichier, page }) => ({
      fichier, page, nom: page.titulaire?.trim() || null,
    }))
    .filter((x): x is typeof x & { nom: string } => Boolean(x.nom));

  if (titulaires.length >= 2) {
    for (let i = 0; i < titulaires.length; i++) {
      for (let j = i + 1; j < titulaires.length; j++) {
        const a = titulaires[i];
        const b = titulaires[j];
        if (!nomsProches(a.nom, b.nom)) {
          ecarts.push({
            cle: `identite-${a.fichier.id}-${b.fichier.id}`,
            severite: "alerte",
            message: `Titulaires divergents entre ${a.fichier.type} et ${b.fichier.type} — à vérifier sur pièces.`,
            preuves: [
              { fichierId: a.fichier.id, page: a.page.page, libelle: a.fichier.type },
              { fichierId: b.fichier.id, page: b.page.page, libelle: b.fichier.type },
            ],
          });
        }
      }
    }
  }

  if (nomLot && titulaires.length) {
    const horsLot = titulaires.filter(({ page }) => statutTitulaire(page, nomLot) === "Nom différent");
    for (const h of horsLot) {
      ecarts.push({
        cle: `identite-lot-${h.fichier.id}-${h.page.page}`,
        severite: "alerte",
        message: `Titulaire lu sur ${h.fichier.type} divergent du nom déclaré du lot.`,
        preuves: [{ fichierId: h.fichier.id, page: h.page.page, libelle: h.fichier.type }],
      });
    }
  }

  const bulletins = pagesDe(lot, ["bulletin"]);
  const releves = pagesDe(lot, ["releve"]);
  const netsBulletin = bulletins
    .map(({ fichier, page }) => ({
      fichier, page,
      net: page.netVerse ?? page.netAvantImpot ?? page.netImposable ?? null,
    }))
    .filter((x) => x.net != null);
  const netsReleve = releves
    .map(({ fichier, page }) => ({
      fichier, page,
      net: page.netVerse ?? null,
    }))
    .filter((x) => x.net != null);

  if (netsBulletin.length && netsReleve.length) {
    for (const b of netsBulletin) {
      const proche = netsReleve.find((r) => Math.abs((r.net as number) - (b.net as number)) <= 100);
      if (!proche) {
        ecarts.push({
          cle: `net-releve-${b.fichier.id}-${b.page.page}`,
          severite: "info",
          message: `Net bulletin (${euroCentimes(b.net as number)}) sans virement proche sur relevé — à rapprocher.`,
          preuves: [
            { fichierId: b.fichier.id, page: b.page.page, libelle: "bulletin" },
            ...netsReleve.slice(0, 2).map((r) => ({
              fichierId: r.fichier.id, page: r.page.page, libelle: "releve",
            })),
          ],
        });
      }
    }
  }

  const baux = pagesDe(lot, ["bail"]).filter(({ page }) => page.loyerMensuel != null);
  if (baux.length && netsBulletin.length) {
    for (const bail of baux) {
      const loyer = bail.page.loyerMensuel as number;
      const nets = netsBulletin.map((b) => b.net as number);
      const maxNet = Math.max(...nets);
      if (loyer > maxNet * 0.5) {
        ecarts.push({
          cle: `loyer-revenu-${bail.fichier.id}`,
          severite: "info",
          message: `Loyer (${euroCentimes(loyer)}) élevé vs nets bulletins lus — vérifier cohérence revenus / logement.`,
          preuves: [
            { fichierId: bail.fichier.id, page: bail.page.page, libelle: "bail" },
            { fichierId: netsBulletin[0].fichier.id, page: netsBulletin[0].page.page, libelle: "bulletin" },
          ],
        });
      }
    }
  }

  const compromis = pagesDe(lot, ["compromis"]).filter(({ page }) => page.prixAcquisition != null);
  if (compromis.length >= 2) {
    const prix = compromis.map((c) => c.page.prixAcquisition as number);
    const uniques = [...new Set(prix)];
    if (uniques.length > 1) {
      ecarts.push({
        cle: "prix-compromis",
        severite: "alerte",
        message: "Prix d’acquisition divergents entre pages / fichiers compromis.",
        preuves: compromis.map((c) => ({
          fichierId: c.fichier.id, page: c.page.page, libelle: "compromis",
        })),
      });
    }
  }

  const avecAdresse = lot.fichiers.flatMap((fichier) =>
    fichier.pages.flatMap((page) => {
      const adresse = page.doubleLecture?.champs.find((c) => c.champ === "adresse" && c.valeur)?.valeur;
      return adresse ? [{ fichier, page, adresse: String(adresse) }] : [];
    }),
  );
  if (avecAdresse.length >= 2) {
    const ref = normaliserAdresse(avecAdresse[0].adresse);
    for (const autre of avecAdresse.slice(1)) {
      if (normaliserAdresse(autre.adresse) !== ref) {
        ecarts.push({
          cle: `adresse-${autre.fichier.id}`,
          severite: "info",
          message: "Adresses lues divergentes entre pièces — à confirmer sur sources.",
          preuves: [
            { fichierId: avecAdresse[0].fichier.id, page: avecAdresse[0].page.page, libelle: avecAdresse[0].fichier.type },
            { fichierId: autre.fichier.id, page: autre.page.page, libelle: autre.fichier.type },
          ],
        });
      }
    }
  }

  const vus = new Set<string>();
  return ecarts.filter((e) => {
    if (vus.has(e.cle)) return false;
    vus.add(e.cle);
    return true;
  });
}
