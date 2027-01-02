import test from "node:test";
import assert from "node:assert/strict";
import {operationsReleve} from "./lecture-credits.ts";

test("Relevé fictif : écritures, solde, montants concurrents et indice ambigu", () => {
  const lignes = operationsReleve("12/11/2026 ECH PRÊT -240,00\nVIR SALAIRE +2 035,47\nBPPF 33,33 99,00\nREJET ECH PRET 120,00\nCOMMISSION D’INTERVENTION 8,00\nSOLDE -36,90\nVIR EPARGNE 50,00\nLOYER 750,00\nCB 9,00", 2);
  assert.deepEqual(lignes.map(l => l.centimes), [24000,203547,null,12000,800,3690,5000,75000]);
  assert.equal(lignes[0].date, "2026-11-12");
  assert.equal(lignes[2].nature, "BPPF à identifier");
  assert.equal(lignes[3].nature, "Rejet possible");
});

test("Échéances proches : isoler le prêt, le titulaire et les mois distincts", async () => {
  const {echeancesRecurrentes} = await import("./lecture-credits.ts");
  const lignes = operationsReleve(["01/10/2026","01/11/2026","28/11/2026","01/12/2026"]
    .map(d => d + " ECH PRET P-ALPHA-8841 -852,40").join("\n") +
    "\n02/11/2026 ECH PRET P-BETA-8842 -852,40", 1).map(op => ({role:"commun",op}));
  lignes.push({...lignes[0],role:"emprunteur"});
  assert.deepEqual(echeancesRecurrentes(lignes), [{role:"commun",reference:"P-ALPHA-8841",
    centimes:85240,mois:["2026-10","2026-11","2026-12"]}]);
});
