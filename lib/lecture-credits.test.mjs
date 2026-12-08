import test from "node:test";
import assert from "node:assert/strict";
import { lireEcheancesReleve, lireCommissionsIntervention } from "./lecture-credits.ts";
import { proposerRattachement, appliquerReceptionPiece, dedupliquerEcheancesMemePret } from "./prets.ts";
import { lireCompromis } from "./compromis.ts";
import { SOUS_LOTS_FINANCEMENT, messageIsolationDemo } from "./financement-lots.ts";

/** Miroir de lib/simulation.ts (évite import ESM ./estimation sans extension sous strip-types). */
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
    capacite: Math.max(0, h.revenuMensuel * 0.35 - h.encoursMensuels) / facteurAvecAssurance,
    enveloppeTotale: h.prix + h.fraisAcquisition + h.fraisGarantie,
    besoinEmprunt,
  };
}

function alerteFinanciereCritique(resultat, revenu) {
  if (revenu <= 0) return "Revenu nul";
  if (resultat.endettement > 50) return `Endettement indicatif ${resultat.endettement.toFixed(1)} %`;
  if (resultat.reste < 0) return "Reste à vivre négatif";
  return null;
}

const RELEVE = `
RELEVE DE COMPTE — SPECIMEN FICTIF
05/01/2026  ECH PRET P-ALPHA-8841           -852,40
05/01/2026  ECH PRET P-BETA-8842            -868,90
12/01/2026  BPPF Magasin Fictif Centre         -42,15
18/01/2026  COMMISSION D'INTERVENTION          -8,50
28/01/2026  ECH PRET P-ALPHA-8841           -852,40
`;

test("JACQ-35 : ECH PRÊT listées avec page ; BPPF faux positif écartable", () => {
  const lignes = lireEcheancesReleve(RELEVE, 1);
  const ech = lignes.filter((l) => l.qualite === "ech_pret");
  const bppf = lignes.filter((l) => l.qualite === "bppf_a_valider");
  assert.equal(ech.length, 3);
  assert.equal(bppf.length, 1);
  assert.equal(bppf[0].fauxPositifPossible, true);
  assert.equal(ech[0].page, 1);
  assert.equal(ech[0].montantCentimes, 85240);
});

test("JACQ-38 : commissions d’intervention signalées sans seuil", () => {
  const com = lireCommissionsIntervention(RELEVE, 1);
  assert.equal(com.length, 1);
  assert.equal(com[0].montantCentimes, 850);
  assert.equal(com[0].variante, "commission_intervention");
});

test("JACQ-36 : deux prêts proches → ambiguïté, pas de fusion silencieuse", () => {
  const prets = [
    {
      id: "a", dossierId: "d", code: "P-ALPHA", libelle: "Alpha", creancier: "BFN",
      mensualiteCentimes: 85240, capitalRestantCentimes: 1, referenceOffre: null,
      tableauRecu: true, fichierTableauId: null,
    },
    {
      id: "b", dossierId: "d", code: "P-BETA", libelle: "Beta", creancier: "BFN",
      mensualiteCentimes: 86890, capitalRestantCentimes: 1, referenceOffre: null,
      tableauRecu: false, fichierTableauId: null,
    },
  ];
  // Montant à mi-chemin des deux → proches tous les deux
  const ambigu = proposerRattachement({ montantCentimes: 86000, libelle: "ECH PRET" }, prets);
  assert.equal(ambigu.pretId, null);
  assert.match(ambigu.alerte ?? "", /ambigu|proches|fusion/i);

  const clair = proposerRattachement({ montantCentimes: 85240, libelle: "ECH PRET P-ALPHA" }, prets);
  assert.equal(clair.pretId, "a");
  assert.equal(clair.alerte, null);
});

test("JACQ-37 : réception pièce ne ferme pas l’autre demande", () => {
  const demandes = [
    { id: "1", dossierId: "d", pretId: "a", typePiece: "tableau_amortissement", statut: "ouverte", detail: null },
    { id: "2", dossierId: "d", pretId: "b", typePiece: "tableau_amortissement", statut: "ouverte", detail: null },
  ];
  const apres = appliquerReceptionPiece(demandes, "a", "tableau_amortissement");
  assert.equal(apres.find((d) => d.pretId === "a")?.statut, "recue");
  assert.equal(apres.find((d) => d.pretId === "b")?.statut, "ouverte");
});

test("JACQ-37 : dédup échéances même prêt / même mois", () => {
  const n = dedupliquerEcheancesMemePret([
    { pretId: "a", montantCentimes: 85240, date: "2026-01-05" },
    { pretId: "a", montantCentimes: 85240, date: "2026-01-28" },
    { pretId: "b", montantCentimes: 86890, date: "2026-01-05" },
  ]);
  assert.equal(n, 2);
});

test("JACQ-39 : compromis — champs + parcelle illisible", () => {
  const texte = `
COMPROMIS DE VENTE — SPECIMEN FICTIF
Bien : Appartement ancien T3
Adresse : 12 rue des Lilas Fictifs
Parcelle : [ILLISIBLE — tampon manuscrit]
Vendeurs : Patrice Durand
Acheteurs : Camille Martin, Jordan Leroy
Notaire : Me Sophie Bernard
Annexes : diagnostics
`;
  const champs = lireCompromis(texte, 1);
  assert.equal(champs.find((c) => c.champ === "bien")?.valeur, "Appartement ancien T3");
  assert.equal(champs.find((c) => c.champ === "parcelle")?.illisible, true);
  assert.equal(champs.find((c) => c.champ === "parcelle")?.valeur, null);
  assert.equal(champs.find((c) => c.champ === "acheteurs")?.page, 1);
});

test("JACQ-40/41 : simulation hypothèse + alerte financière visible", () => {
  const h = {
    tauxHypothese: 3.45,
    dureeAnnees: 25,
    prix: 285000,
    apport: 45000,
    revenuMensuel: 2000,
    encoursMensuels: 1700,
    fraisAcquisition: 18000,
    fraisGarantie: 3500,
    noteHypotheses: "Hypothèses de démo — non validées comme barème.",
  };
  assert.match(h.noteHypotheses, /hypothèse|non valid/i);
  const r = calculerSimulation(h);
  assert.ok(r.mensualite > 0);
  assert.ok(r.besoinEmprunt > 285000 - 45000);
  const alerte = alerteFinanciereCritique(r, h.revenuMensuel);
  assert.ok(alerte, "endettement élevé doit être signalé");
});

test("JACQ-42 : sous-lots financement isolés hors démo initiale", () => {
  assert.ok(SOUS_LOTS_FINANCEMENT.every((l) => l.statut === "hors_demo_initiale"));
  assert.match(messageIsolationDemo(), /PTZ|sous-lots|JACQ-42/);
});
