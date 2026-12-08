/**
 * Phase 7 — points d’arrêt p.21 (JACQ-66) : garde-fous automatisables.
 * Données 100 % fictives. Pas de pilote réel.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { autoriser, motifRefus } from "./droits.ts";
import { peutRelancerPourOcr, detecterDoublonRelance } from "./relances.ts";

/** Miroir de lib/simulation.ts (évite import ESM ./estimation sous strip-types). */
function calculerSimulation(h) {
  const besoinEmprunt = Math.max(0, h.prix + h.fraisAcquisition + h.fraisGarantie - h.apport);
  const tauxMensuel = h.tauxHypothese / 1200;
  const mois = h.dureeAnnees * 12;
  const facteur = tauxMensuel ? tauxMensuel / (1 - (1 + tauxMensuel) ** -mois) : 1 / mois;
  const facteurAvecAssurance = facteur + 0.003 / 12;
  const mensualite = Math.max(0, besoinEmprunt) * facteurAvecAssurance;
  return {
    mensualite,
    endettement: h.revenuMensuel > 0 ? ((mensualite + h.encoursMensuels) / h.revenuMensuel) * 100 : 0,
    reste: h.revenuMensuel - h.encoursMensuels - mensualite,
  };
}

function alerteFinanciereCritique(resultat, revenu) {
  if (revenu <= 0) return "Revenu nul";
  if (resultat.endettement > 50) return `Endettement indicatif ${resultat.endettement.toFixed(1)} %`;
  if (resultat.reste < 0) return "Reste à vivre négatif";
  return null;
}

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const scenarios = JSON.parse(
  readFileSync(join(root, "fixtures/recette-abc/scenarios.json"), "utf8"),
);
const veriteB = JSON.parse(
  readFileSync(join(root, "fixtures/preuve-clic/verite.json"), "utf8"),
);
const veriteC = JSON.parse(
  readFileSync(join(root, "fixtures/dossier-c/verite.json"), "utf8"),
);

test("JACQ-66 : scenarios.json couvre A/B/C et 7 points d’arrêt", () => {
  assert.equal(scenarios.dossiers.A.titre.includes("Salarié"), true);
  assert.equal(scenarios.dossiers.B.identitesFictives.length, 2);
  assert.equal(scenarios.dossiers.C.controles.includes("pas_fusion_silencieuse"), true);
  assert.equal(scenarios.pointsArret.length, 7);
  assert.ok(scenarios.pointsArret.every((p) => p.bloquant === true));
});

test("Point d’arrêt 1 : agence / inter-cabinets refusent lire_piece", () => {
  const agence = {
    role: "agence",
    cabinetId: "cabinet-fictif-nord",
    agenceId: "orpi-a-fictif",
    revoque: false,
    dossierCabinetId: "cabinet-fictif-nord",
    dossierAgenceId: "orpi-a-fictif",
  };
  assert.equal(autoriser(agence, "lire_piece"), false);
  assert.match(motifRefus(agence, "lire_piece"), /pièces|point d.arrêt/i);

  const autreCabinet = {
    role: "courtier",
    cabinetId: "cabinet-fictif-sud",
    agenceId: null,
    revoque: false,
    dossierCabinetId: "cabinet-fictif-nord",
    dossierAgenceId: null,
  };
  assert.equal(autoriser(autreCabinet, "lire_piece"), false);
  assert.match(motifRefus(autreCabinet, "lire_piece"), /inter-cabinets|point d.arrêt/i);
});

test("Point d’arrêt 2 : vérité B — janvier co = Jordan, pas Camille", () => {
  assert.equal(veriteB.coemprunteur, "Jordan Leroy");
  assert.equal(veriteB.janvier_co.fichier, "jordan-2026-01.pdf");
  assert.notEqual(veriteB.janvier_co.fichier.includes("camille"), true);
  const janvierCo = veriteB.fichiers.find((f) => f.fichier === "jordan-2026-01.pdf");
  assert.equal(janvierCo.role, "coemprunteur");
  assert.equal(janvierCo.titulaire, "Jordan Leroy");
});

test("Point d’arrêt 3 : alerte financière critique non silencieuse", () => {
  const hypotheses = {
    tauxHypothese: 3.45,
    dureeAnnees: 25,
    prix: 450000,
    apport: 10000,
    revenuMensuel: 1800,
    encoursMensuels: 900,
    fraisAcquisition: 18000,
    fraisGarantie: 3500,
    assuranceMensuelleIncluse: true,
    vue: "mensualite_capitale",
    noteHypotheses: "fixture recette",
  };
  const resultat = calculerSimulation(hypotheses);
  const alerte = alerteFinanciereCritique(resultat, hypotheses.revenuMensuel);
  assert.ok(alerte, "une alerte doit être émise (pas de silence)");
});

test("Point d’arrêt 4 : doublon de relance détecté + OCR seul bloqué", () => {
  assert.equal(peutRelancerPourOcr(true).ok, false);
  const existantes = [
    { pieceManquante: "tableau_amortissement", statut: "planifiee", motifBlocage: null },
  ];
  assert.ok(detecterDoublonRelance("tableau_amortissement", existantes));
  assert.equal(detecterDoublonRelance("identite", existantes), null);
});

test("Point d’arrêt 5 / dossier C : deux prêts distincts, pas de fusion dans la vérité", () => {
  assert.equal(veriteC.prets.length, 2);
  assert.notEqual(veriteC.prets[0].code, veriteC.prets[1].code);
  assert.equal(veriteC.prets[0].tableau_recu, true);
  assert.equal(veriteC.prets[1].tableau_recu, false);
  assert.equal(veriteC.attendus.demande_ouverte_beta, true);
});

test("Point d’arrêt 7 : corpus n’inclut pas d’anciens dossiers clients", () => {
  const texte = JSON.stringify(scenarios);
  assert.equal(/client[s]? réels|NIF|CNI réelle/i.test(texte), false);
  assert.ok(scenarios.contrainte === "fictif-uniquement");
});
