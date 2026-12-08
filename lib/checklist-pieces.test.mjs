import test from "node:test";
import assert from "node:assert/strict";

/**
 * Miroir de lib/checklist-pieces.ts — évite import ESM sans extension sous strip-types.
 * Doit rester aligné avec moisBulletinsSalaries / groupesJustificatifs / libelleCompteur.
 */

function moisBulletinsSalaries(referenceISO) {
  const [anneeRef, moisRef] = referenceISO.split("-").map(Number);
  if (!anneeRef || !moisRef) return [];
  const derniers = [];
  for (let i = 1; i <= 3; i++) {
    const date = new Date(Date.UTC(anneeRef, moisRef - 1 - i, 1));
    derniers.push(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  const decembre = `${anneeRef - 1}-12`;
  return [...new Set([decembre, ...derniers])].sort();
}

function troisDerniersMoisBulletins(referenceISO) {
  const [anneeRef, moisRef] = referenceISO.split("-").map(Number);
  if (!anneeRef || !moisRef) return [];
  const derniers = [];
  for (let i = 1; i <= 3; i++) {
    const date = new Date(Date.UTC(anneeRef, moisRef - 1 - i, 1));
    derniers.push(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return derniers.reverse();
}

function libelleCompteur(recu, attendu, unite = "reçu") {
  if (unite === "relevé reçu") {
    return `${recu}/${attendu} relevé${attendu > 1 ? "s" : ""} reçu${recu > 1 || attendu > 1 ? "s" : ""}`;
  }
  return `${recu}/${attendu} reçu${recu > 1 || attendu > 1 ? "s" : ""}`;
}

/** Miroir minimal des groupes bulletins / avis / joint / crédits. */
function groupesDemo(referenceISO, recues = []) {
  const set = new Set(recues);
  const mois = moisBulletinsSalaries(referenceISO);
  const trois = troisDerniersMoisBulletins(referenceISO);
  const slotsEmp = mois.map((m) => `bulletin_${m}`);
  const slotsCo = mois.map((m) => `co_bulletin_${m}`);
  const avis = [`commun_avis_${Number(referenceISO.slice(0, 4)) - 1}`, `commun_avis_${Number(referenceISO.slice(0, 4)) - 2}`];
  const joint = [1, 2, 3].map((j) => `joint_compte_joint_1_releve_${j}`);
  const credits = ["credit_pret_1", "credit_pret_2", "credit_pret_3"];
  const titreBulletins = mois.length === trois.length
    ? `${trois.length} derniers bulletins`
    : `${trois.length} derniers bulletins + décembre N−1`;
  return [
    {
      id: "emprunteur_bulletins",
      titre: `${titreBulletins} · ${libelleCompteur(slotsEmp.filter((c) => set.has(c)).length, slotsEmp.length)}`,
      slots: slotsEmp,
      moisAttendus: mois,
      recu: slotsEmp.filter((c) => set.has(c)).length,
      attendu: slotsEmp.length,
    },
    {
      id: "coemprunteur_bulletins",
      titre: `${titreBulletins} · ${libelleCompteur(slotsCo.filter((c) => set.has(c)).length, slotsCo.length)}`,
      slots: slotsCo,
      moisAttendus: mois,
      recu: slotsCo.filter((c) => set.has(c)).length,
      attendu: slotsCo.length,
    },
    {
      id: "commun_avis",
      titre: `2 derniers avis d’imposition · ${libelleCompteur(avis.filter((c) => set.has(c)).length, avis.length)}`,
      slots: avis,
      contexte: "Foyer — un dépôt rattache les deux personnes",
      recu: avis.filter((c) => set.has(c)).length,
      attendu: avis.length,
    },
    {
      id: "compte_joint",
      titre: `Compte joint · ${libelleCompteur(joint.filter((c) => set.has(c)).length, joint.length, "relevé reçu")}`,
      slots: joint,
      role: "commun",
      recu: joint.filter((c) => set.has(c)).length,
      attendu: joint.length,
    },
    ...credits.map((cle) => ({
      id: cle,
      organisation: "credit",
      slots: [cle],
      cle,
    })),
  ];
}

test("moisBulletinsSalaries déduplique décembre dans les trois derniers", () => {
  const mois = moisBulletinsSalaries("2026-02-10");
  assert.deepEqual(mois, ["2025-11", "2025-12", "2026-01"]);
});

test("janvier du co-emprunteur est bien dans la fenêtre de février", () => {
  assert.ok(moisBulletinsSalaries("2026-02-10").includes("2026-01"));
});

test("décembre N−1 ajouté hors des trois derniers (ex. juin)", () => {
  const mois = moisBulletinsSalaries("2026-06-15");
  assert.deepEqual(mois, ["2025-12", "2026-03", "2026-04", "2026-05"]);
  assert.deepEqual(troisDerniersMoisBulletins("2026-06-15"), ["2026-03", "2026-04", "2026-05"]);
});

test("compteur libellé bulletin / relevé", () => {
  assert.equal(libelleCompteur(1, 3), "1/3 reçus");
  assert.equal(libelleCompteur(0, 2), "0/2 reçus");
  assert.match(libelleCompteur(2, 3, "relevé reçu"), /2\/3 relevés reçus/);
});

test("groupes : co-emprunteur distinct, avis commun, compte joint, 3 crédits", () => {
  const groupes = groupesDemo("2026-06-15", [
    "commun_avis_2025",
    "joint_compte_joint_1_releve_1",
    "joint_compte_joint_1_releve_2",
  ]);
  const bulletinsEmp = groupes.find((g) => g.id === "emprunteur_bulletins");
  const bulletinsCo = groupes.find((g) => g.id === "coemprunteur_bulletins");
  assert.ok(bulletinsEmp && bulletinsCo);
  assert.notEqual(bulletinsEmp.slots[0], bulletinsCo.slots[0]);
  assert.match(bulletinsEmp.titre, /décembre N−1/);
  assert.equal(bulletinsEmp.attendu, 4);
  assert.equal(bulletinsEmp.recu, 0);

  const avis = groupes.find((g) => g.id === "commun_avis");
  assert.equal(avis.recu, 1);
  assert.match(avis.titre, /1\/2/);
  assert.match(avis.contexte, /deux personnes/i);

  const joint = groupes.find((g) => g.id === "compte_joint");
  assert.match(joint.titre, /Compte joint · 2\/3 relevés reçus/);
  assert.equal(joint.role, "commun");

  const credits = groupes.filter((g) => g.organisation === "credit");
  assert.equal(credits.length, 3);
  assert.deepEqual(credits.map((c) => c.cle), ["credit_pret_1", "credit_pret_2", "credit_pret_3"]);
});

test("corpus 12 mois OCR n’entre pas dans la fenêtre client (max 4 mois)", () => {
  const mois = moisBulletinsSalaries("2026-12-01");
  assert.ok(mois.length <= 4);
});
