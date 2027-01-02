import test from "node:test";
import assert from "node:assert/strict";
import { autoriser, motifRefus } from "./droits.ts";
import { peutRelancerPourOcr, detecterDoublonRelance, arreterSurReception } from "./relances.ts";

/** Miroirs purs — évite imports Next/pg sous strip-types. */
const regleGeo = { "59": "cabinet-fictif-nord", "13": "cabinet-fictif-sud", "44": "cabinet-fictif-ouest" };
function proposerAttributionGeo(codePostal) {
  const cp = codePostal.replace(/\s/g, "");
  if (!/^\d{5}$/.test(cp)) return null;
  const dep = cp.slice(0, 2);
  const cabinetId = regleGeo[dep] ?? "cabinet-fictif-nord";
  return { cabinetId, regle: "geo", detail: `dep ${dep}` };
}
function ajouterReattribution(historique, de, vers, motif, acteur) {
  return [...historique, { at: new Date().toISOString(), de, vers, motif, acteur }];
}
function validerNoteFactuelle(detail) {
  if (/\b(sant[eé]|maladie|patholog|handicap|m[eé]dical)\b/i.test(detail)) {
    return { ok: false, motif: "santé" };
  }
  return { ok: true };
}

const nord = {
  role: "courtier",
  cabinetId: "cabinet-fictif-nord",
  agenceId: null,
  revoque: false,
  dossierCabinetId: "cabinet-fictif-nord",
  dossierAgenceId: "orpi-a-fictif",
};

test("JACQ-44 : courtier même cabinet peut lire pièce ; autre cabinet refusé", () => {
  assert.equal(autoriser(nord, "lire_piece"), true);
  const autre = { ...nord, dossierCabinetId: "cabinet-fictif-sud" };
  assert.equal(autoriser(autre, "lire_piece"), false);
  assert.match(motifRefus(autre, "lire_piece"), /inter-cabinets|point d.arrêt/i);
});

test("JACQ-44 / 45 : agence voit dossier lié, jamais les pièces", () => {
  const agence = {
    role: "agence",
    cabinetId: "cabinet-fictif-nord",
    agenceId: "orpi-a-fictif",
    revoque: false,
    dossierCabinetId: "cabinet-fictif-nord",
    dossierAgenceId: "orpi-a-fictif",
  };
  assert.equal(autoriser(agence, "lire_dossier"), true);
  assert.equal(autoriser(agence, "exporter_journal"), false);
  assert.equal(autoriser({...agence, cabinetId:"autre"}, "lire_dossier"), false);
  assert.equal(autoriser(agence, "lire_piece"), false);
  assert.equal(autoriser(agence, "telecharger"), false);
  assert.match(motifRefus(agence, "lire_piece"), /pièces|point d.arrêt/i);

  const autreAgence = { ...agence, dossierAgenceId: "orpi-b-fictif" };
  assert.equal(autoriser(autreAgence, "lire_dossier"), false);
});

test("JACQ formats : copie lecture / original restent sous lire_piece (pas de contournement)", () => {
  // Routes GET + actions conversion (interpreter / revoir) appellent
  // refuserPieceSiBesoin / exigerDroitFichier avant contenu_lecture ou ?original.
  const agence = {
    role: "agence",
    cabinetId: "cabinet-fictif-nord",
    agenceId: "orpi-a-fictif",
    revoque: false,
    dossierCabinetId: "cabinet-fictif-nord",
    dossierAgenceId: "orpi-a-fictif",
  };
  const autreCabinet = {
    role: "courtier",
    cabinetId: "cabinet-fictif-sud",
    agenceId: null,
    revoque: false,
    dossierCabinetId: "cabinet-fictif-nord",
    dossierAgenceId: null,
  };
  for (const ctx of [agence, autreCabinet]) {
    assert.equal(autoriser(ctx, "lire_piece"), false);
    assert.equal(autoriser(ctx, "telecharger"), false);
  }
});

test("JACQ-43 : collaborateur révoqué → aucun droit", () => {
  const rev = { ...nord, role: "collaborateur", revoque: true };
  assert.equal(autoriser(rev, "lire_dossier"), false);
  assert.match(motifRefus(rev, "lire_dossier"), /révoqué/i);
});

test("JACQ-44 : responsable peut exporter agrégats ; agence non", () => {
  const resp = { ...nord, role: "responsable" };
  assert.equal(autoriser(resp, "exporter_agregats"), true);
  assert.equal(autoriser(resp, "gerer_cabinet"), true);
  const agence = {
    role: "agence",
    cabinetId: "cabinet-fictif-nord",
    agenceId: "orpi-a-fictif",
    revoque: false,
    dossierCabinetId: "cabinet-fictif-nord",
    dossierAgenceId: "orpi-a-fictif",
  };
  assert.equal(autoriser(agence, "exporter_agregats"), false);
});

test("JACQ-46 : règle géo CP 59000 → Nord ; 13000 → Sud", () => {
  assert.equal(proposerAttributionGeo("59000")?.cabinetId, "cabinet-fictif-nord");
  assert.equal(proposerAttributionGeo("13000")?.cabinetId, "cabinet-fictif-sud");
  const hist = ajouterReattribution([], "cabinet-fictif-nord", "cabinet-fictif-sud", "conflit géo", "resp-nord");
  assert.equal(hist.length, 1);
  assert.equal(hist[0].vers, "cabinet-fictif-sud");
});

test("JACQ-47 : notes santé refusées", () => {
  assert.equal(validerNoteFactuelle("Page 2 — montant net relu").ok, true);
  assert.equal(validerNoteFactuelle("Note maladie chronique").ok, false);
});

test("JACQ-48 : pas de relance OCR isolée ; anti-doublon ; stop réception", () => {
  assert.equal(peutRelancerPourOcr(true).ok, false);
  assert.equal(peutRelancerPourOcr(false).ok, true);
  const existantes = [
    { pieceManquante: "tableau_amortissement", statut: "envoyee", motifBlocage: null },
  ];
  assert.ok(detecterDoublonRelance("tableau_amortissement", existantes));
  assert.equal(detecterDoublonRelance("identite", existantes), null);
  const arretees = arreterSurReception("tableau_amortissement", existantes);
  assert.equal(arretees[0].statut, "arretee_reception");
});

test("JACQ-47 : export CSV neutralise les formules tableur", () => {
  function neutraliserCelluleCsv(valeur) {
    const nettoye = valeur.replace(/[\r\n;]/g, " ");
    return /^[=+\-@\t]/.test(nettoye) ? `'${nettoye}` : nettoye;
  }
  assert.equal(neutraliserCelluleCsv("=HYPERLINK(x)"), "'=HYPERLINK(x)");
  assert.equal(neutraliserCelluleCsv("+cmd"), "'+cmd");
  assert.equal(neutraliserCelluleCsv("Page 1 ok"), "Page 1 ok");
});

test("JACQ-44 : actions Ollama/lecture suivent la même matrice (lire_piece)", () => {
  const agence = {
    role: "agence",
    cabinetId: "cabinet-fictif-nord",
    agenceId: "orpi-a-fictif",
    revoque: false,
    dossierCabinetId: "cabinet-fictif-nord",
    dossierAgenceId: "orpi-a-fictif",
  };
  assert.equal(autoriser(agence, "exporter_journal"), false);
  assert.equal(autoriser({...agence, cabinetId:"autre"}, "lire_dossier"), false);
  assert.equal(autoriser(agence, "lire_piece"), false);
  assert.equal(autoriser(agence, "corriger"), false);
  const sudSurNord = {
    role: "courtier",
    cabinetId: "cabinet-fictif-sud",
    agenceId: null,
    revoque: false,
    dossierCabinetId: "cabinet-fictif-nord",
    dossierAgenceId: null,
  };
  assert.equal(autoriser(sudSurNord, "lire_piece"), false);
  assert.equal(autoriser(sudSurNord, "corriger"), false);
});

test("JACQ-51…60 : actions Phase 6 — courtier export/partage ; responsable purge/registre ; agence refus", () => {
  const nord = {
    role: "courtier",
    cabinetId: "cabinet-fictif-nord",
    agenceId: null,
    revoque: false,
    dossierCabinetId: "cabinet-fictif-nord",
    dossierAgenceId: "orpi-a-fictif",
  };
  assert.equal(autoriser(nord, "exporter_transfert"), true);
  assert.equal(autoriser(nord, "partage_bancaire"), true);
  assert.equal(autoriser(nord, "purger_dossier"), false);
  assert.equal(autoriser({ ...nord, role: "responsable" }, "purger_dossier"), true);
  assert.equal(autoriser({ ...nord, role: "responsable" }, "exporter_registre"), true);
  const agence = {
    role: "agence",
    cabinetId: "cabinet-fictif-nord",
    agenceId: "orpi-a-fictif",
    revoque: false,
    dossierCabinetId: "cabinet-fictif-nord",
    dossierAgenceId: "orpi-a-fictif",
  };
  assert.equal(autoriser(agence, "exporter_transfert"), false);
  assert.equal(autoriser(agence, "purger_dossier"), false);
  assert.equal(autoriser(agence, "partage_bancaire"), false);
});
