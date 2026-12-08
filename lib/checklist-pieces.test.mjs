import test from "node:test";
import assert from "node:assert/strict";

/** Copie locale de la règle H-déc pour test sans imports TS croisés. */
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

test("moisBulletinsSalaries déduplique décembre dans les trois derniers", () => {
  const mois = moisBulletinsSalaries("2026-02-10");
  assert.deepEqual(mois, ["2025-11", "2025-12", "2026-01"]);
});

test("janvier du co-emprunteur est bien dans la fenêtre de février", () => {
  assert.ok(moisBulletinsSalaries("2026-02-10").includes("2026-01"));
});
