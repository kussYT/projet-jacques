import test from "node:test";
import assert from "node:assert/strict";

/** Miroir de moisBulletinsSalaries (H-déc) — même logique que lib/checklist-pieces.ts */
function moisBulletinsSalaries(referenceISO) {
  const [anneeRef, moisRef] = referenceISO.split("-").map(Number);
  if (!anneeRef || !moisRef) return [];
  const derniers = [];
  for (let i = 1; i <= 3; i++) {
    const date = new Date(Date.UTC(anneeRef, moisRef - 1 - i, 1));
    derniers.push(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return [...new Set([`${anneeRef - 1}-12`, ...derniers])].sort();
}

function preuveBulletin(lot, role, mois, nomAttendu) {
  const candidats = lot.fichiers
    .filter((f) => f.type === "bulletin" && (f.personneRole ?? "emprunteur") === role)
    .flatMap((fichier) => fichier.pages
      .filter((page) => page.mois === mois && page.titulaire === nomAttendu)
      .map((page) => ({ fichier, page })));
  return candidats.length === 1 ? candidats[0] : null;
}

const SEUIL_ALERTE_ECART = 0.35;
const SEUIL_ALERTE_ABS_CENTIMES = 50_000;

/** Miroir de calculerRevenuRetenu (lib/revenu-retenu.ts) — hypothèse H-base. */
function calculerRevenuRetenu(params) {
  const fenetre = moisBulletinsSalaries(params.referenceISO);
  const personnes = [
    { role: "emprunteur", nom: params.nomEmprunteur, declare: params.revenuDeclare },
  ];
  if (params.nomCoemprunteur) {
    personnes.push({
      role: "coemprunteur",
      nom: params.nomCoemprunteur,
      declare: params.revenuDeclareCo,
    });
  }

  return personnes.map(({ role, nom, declare }) => {
    const mois = fenetre.map((periode) => {
      const source = preuveBulletin(params.lot, role, periode, nom);
      if (!source) {
        return { periode, montantCentimes: null, source: "manquant", entreDansCalcul: false };
      }
      const revue = params.revues.find((r) => r.fichier_id === source.fichier.id && r.page === source.page.page);
      if (revue && revue.montant_centimes != null) {
        return {
          periode,
          montantCentimes: revue.montant_centimes,
          source: "validation_humaine",
          entreDansCalcul: true,
        };
      }
      return {
        periode,
        montantCentimes: source.page.netImposable ?? source.page.netAvantImpot ?? null,
        source: "proposition",
        entreDansCalcul: false,
      };
    });

    const alertes = [];
    for (const fichier of params.lot.fichiers.filter((f) =>
      f.type === "bulletin" && (f.personneRole ?? "emprunteur") === role)) {
      for (const page of fichier.pages) {
        if (!page.mois || fenetre.includes(page.mois)) continue;
        const revue = params.revues.find((r) => r.fichier_id === fichier.id && r.page === page.page);
        if (revue?.montant_centimes != null) {
          alertes.push(`Correction sur ${page.mois} hors fenêtre H-déc — n’entre pas dans le revenu retenu.`);
        }
      }
    }

    const valides = mois.filter((m) => m.entreDansCalcul && m.montantCentimes != null);
    const retenuCentimes = valides.length
      ? Math.round(valides.reduce((s, m) => s + m.montantCentimes, 0) / valides.length)
      : null;

    const declareCentimes = declare * 100;
    if (retenuCentimes != null) {
      const ecart = Math.abs(retenuCentimes - declareCentimes);
      const relatif = declareCentimes > 0 ? ecart / declareCentimes : 1;
      if (ecart >= SEUIL_ALERTE_ABS_CENTIMES && relatif >= SEUIL_ALERTE_ECART) {
        alertes.push(
          `Écart aberrant : retenu ${retenuCentimes / 100} vs déclaré ${declareCentimes / 100}`,
        );
      }
    }
    for (const m of valides) {
      const ecart = Math.abs(m.montantCentimes - declareCentimes);
      const relatif = declareCentimes > 0 ? ecart / declareCentimes : 1;
      if (ecart >= SEUIL_ALERTE_ABS_CENTIMES && relatif >= SEUIL_ALERTE_ECART) {
        alertes.push(`Mois ${m.periode} validé à ${m.montantCentimes / 100} — écart fort vs déclaré.`);
      }
    }

    return {
      role,
      declareCentimes,
      retenuCentimes,
      regle: valides.length
        ? `moyenne de ${valides.length} mois validé(s)`
        : `aucun mois validé sur [${fenetre.join(", ")}]`,
      mois,
      alertes: [...new Set(alertes)],
    };
  });
}

function montantsFoyerPourEstimation(lignes) {
  const emp = lignes.find((l) => l.role === "emprunteur");
  const co = lignes.find((l) => l.role === "coemprunteur");
  const aValide = lignes.some((l) => l.retenuCentimes != null);
  return {
    emprunteur: emp?.retenuCentimes != null
      ? Math.round(emp.retenuCentimes / 100)
      : Math.round((emp?.declareCentimes ?? 0) / 100),
    coemprunteur: co?.retenuCentimes != null
      ? Math.round(co.retenuCentimes / 100)
      : Math.round((co?.declareCentimes ?? 0) / 100),
    source: aValide ? "retenu_valide" : "declare",
  };
}

function lotDemo() {
  return {
    fichiers: [
      {
        id: "f-jan-co", type: "bulletin", personneRole: "coemprunteur",
        pages: [{ page: 1, mois: "2026-01", titulaire: "Jordan Leroy", netImposable: 220_000 }],
      },
      {
        id: "f-dec-co", type: "bulletin", personneRole: "coemprunteur",
        pages: [{ page: 1, mois: "2025-12", titulaire: "Jordan Leroy", netImposable: 220_000 }],
      },
      {
        id: "f-nov-co", type: "bulletin", personneRole: "coemprunteur",
        pages: [{ page: 1, mois: "2025-11", titulaire: "Jordan Leroy", netImposable: 220_000 }],
      },
      {
        id: "f-jan-emp", type: "bulletin", personneRole: "emprunteur",
        pages: [{ page: 1, mois: "2026-01", titulaire: "Camille Martin", netImposable: 243_000 }],
      },
    ],
  };
}

const baseParams = {
  lot: lotDemo(),
  nomEmprunteur: "Camille Martin",
  nomCoemprunteur: "Jordan Leroy",
  revenuDeclare: 2430,
  revenuDeclareCo: 2200,
  referenceISO: "2026-02-10",
};

test("fenêtre février inclut janvier (critère Marius)", () => {
  assert.deepEqual(moisBulletinsSalaries("2026-02-10"), ["2025-11", "2025-12", "2026-01"]);
});

test("sans validation humaine → retenu null, estimation sur déclaré", () => {
  const lignes = calculerRevenuRetenu({ ...baseParams, revues: [] });
  const co = lignes.find((l) => l.role === "coemprunteur");
  assert.equal(co.retenuCentimes, null);
  assert.match(co.regle, /aucun mois validé/i);
  const foyer = montantsFoyerPourEstimation(lignes);
  assert.equal(foyer.coemprunteur, 2200);
  assert.equal(foyer.source, "declare");
});

test("correction janvier 10 000 € recalcule le retenu co-emprunteur (H-base)", () => {
  const revues = [{
    id: "1", fichier_id: "f-jan-co", page: 1, montant_centimes: 1_000_000, citation: "Net imposable",
  }];
  const lignes = calculerRevenuRetenu({ ...baseParams, revues });
  const co = lignes.find((l) => l.role === "coemprunteur");
  assert.equal(co.retenuCentimes, 1_000_000, "un seul mois validé → moyenne = ce mois");
  assert.equal(co.mois.find((m) => m.periode === "2026-01").entreDansCalcul, true);
  assert.equal(co.mois.find((m) => m.periode === "2025-11").entreDansCalcul, false);

  const foyer = montantsFoyerPourEstimation(lignes);
  assert.equal(foyer.coemprunteur, 10_000);
  assert.equal(foyer.emprunteur, 2430);
  assert.equal(foyer.source, "retenu_valide");
  assert.equal(foyer.emprunteur + foyer.coemprunteur, 12_430);
});

test("moyenne de plusieurs mois validés", () => {
  const revues = [
    { id: "1", fichier_id: "f-jan-co", page: 1, montant_centimes: 1_000_000 },
    { id: "2", fichier_id: "f-dec-co", page: 1, montant_centimes: 200_000 },
  ];
  const lignes = calculerRevenuRetenu({ ...baseParams, revues });
  const co = lignes.find((l) => l.role === "coemprunteur");
  assert.equal(co.retenuCentimes, 600_000);
});

test("écart aberrant 10 000 vs 2 200 déclenche une alerte", () => {
  const revues = [{
    id: "1", fichier_id: "f-jan-co", page: 1, montant_centimes: 1_000_000,
  }];
  const lignes = calculerRevenuRetenu({ ...baseParams, revues });
  const co = lignes.find((l) => l.role === "coemprunteur");
  assert.ok(co.alertes.some((a) => /écart/i.test(a)));
  assert.ok(1_000_000 - 220_000 >= SEUIL_ALERTE_ABS_CENTIMES);
});

test("correction hors fenêtre H-déc n’entre pas et est signalée", () => {
  const lot = lotDemo();
  lot.fichiers.push({
    id: "f-oct-co", type: "bulletin", personneRole: "coemprunteur",
    pages: [{ page: 1, mois: "2025-10", titulaire: "Jordan Leroy", netImposable: 220_000 }],
  });
  const revues = [{ id: "1", fichier_id: "f-oct-co", page: 1, montant_centimes: 999_900 }];
  const lignes = calculerRevenuRetenu({ ...baseParams, lot, revues });
  const co = lignes.find((l) => l.role === "coemprunteur");
  assert.equal(co.retenuCentimes, null);
  assert.ok(co.alertes.some((a) => /hors fenêtre/i.test(a)));
});
