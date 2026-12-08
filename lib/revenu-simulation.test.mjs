import test from "node:test";
import assert from "node:assert/strict";
import {
  revenuFoyerPourSimulation,
  revenuPersonnePourSimulation,
} from "./revenu-simulation.ts";

/** Miroir de l’allocation sous verrou dossiers FOR UPDATE. */
export function prochainNumeroVersion(maxExistant) {
  return maxExistant + 1;
}

test("fiscal emprunteur + H-base co → foyer inclut le retenu co (pas le déclaré)", () => {
  // Sans correctif : early-return fiscal utilisait co déclaré (2200) au lieu de H-base (6090).
  const foyer = revenuFoyerPourSimulation(
    { declare: 2430, fiscal: 2500, retenuHbase: null },
    { declare: 2200, fiscal: null, retenuHbase: 6090 },
  );
  assert.equal(foyer.revenuMensuel, 2500 + 6090);
  assert.match(foyer.sourceRevenu, /emprunteur:fiscal/);
  assert.match(foyer.sourceRevenu, /co:H-base/);
});

test("H-base des deux sans fiscal", () => {
  const foyer = revenuFoyerPourSimulation(
    { declare: 2430, fiscal: null, retenuHbase: 2410 },
    { declare: 2200, fiscal: null, retenuHbase: 2180 },
  );
  assert.equal(foyer.revenuMensuel, 2410 + 2180);
});

test("revenu_retenu colonne avant déclaré (emprunteur seul)", () => {
  assert.equal(
    revenuPersonnePourSimulation({
      declare: 2400, fiscal: null, retenuHbase: null, revenuRetenuColonne: 2350,
    }),
    2350,
  );
});

test("allocation de numéro : deux lectures concurrentes du même MAX → même numéro (besoin FOR UPDATE)", () => {
  const maxLuParA = 2;
  const maxLuParB = 2; // sans verrou, les deux voient le même MAX
  assert.equal(prochainNumeroVersion(maxLuParA), prochainNumeroVersion(maxLuParB));
  // Sous verrou dossiers FOR UPDATE, le 2ᵉ MAX voit déjà la V3 insertée → 4.
  assert.equal(prochainNumeroVersion(3), 4);
});
