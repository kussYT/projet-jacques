import test from "node:test";
import assert from "node:assert/strict";

/** Miroir de montantCentimes / lireNet / resoudreDecisionRevue — lib/decision-revue.ts */
function montantCentimes(saisie) {
  const match = saisie.trim().match(/^(\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d{1,8})[,.](\d{2})(?:\s*(?:€|EUR))?$/i);
  if (!match) return null;
  return Number(match[1].replace(/\s/g, "")) * 100 + Number(match[2]);
}

function lireNet(interpretation) {
  if (interpretation?.etat !== "lu") return null;
  const lignes = interpretation.extraits.filter(({ champ }) => champ === "net_avant_impot");
  const montants = new Set(lignes.map(({ valeur }) => montantCentimes(valeur)));
  const montant = montants.size === 1 ? montantCentimes(lignes[0].valeur) : null;
  return montant === null ? null : { montant, citation: lignes[0].citation };
}

function resoudreDecisionRevue({ decision, interpretation, montantSaisi, citationSaisie }) {
  if (decision === "illisible") return { montant: null, citation: null };
  const original = lireNet(interpretation);
  const saisie = montantSaisi.trim();
  const citation = citationSaisie.trim();
  const montantFormulaire = saisie
    ? montantCentimes(saisie.includes(",") || saisie.includes(".") ? saisie : `${saisie},00`)
    : null;
  if (decision === "confirmer") {
    return {
      montant: original?.montant ?? montantFormulaire,
      citation: original?.citation ?? (citation || null),
    };
  }
  return { montant: montantFormulaire, citation: citation || null };
}

test("Confirmer sans net IA utilise la proposition formulaire (bug Marius)", () => {
  const r = resoudreDecisionRevue({
    decision: "confirmer",
    interpretation: { etat: "indisponible" },
    montantSaisi: "2200,00",
    citationSaisie: "Net imposable",
  });
  assert.equal(r.montant, 220_000);
  assert.equal(r.citation, "Net imposable");
});

test("Confirmer avec net IA garde la proposition IA", () => {
  const r = resoudreDecisionRevue({
    decision: "confirmer",
    interpretation: {
      etat: "lu",
      extraits: [{ champ: "net_avant_impot", valeur: "2 150,00", citation: "Net avant impôt" }],
    },
    montantSaisi: "9999,00",
    citationSaisie: "Autre",
  });
  assert.equal(r.montant, 215_000);
  assert.equal(r.citation, "Net avant impôt");
});

test("Corriger enregistre 10 000 €", () => {
  const r = resoudreDecisionRevue({
    decision: "corriger",
    interpretation: null,
    montantSaisi: "10000,00",
    citationSaisie: "Net imposable",
  });
  assert.equal(r.montant, 1_000_000);
});

test("Illisible sans montant", () => {
  const r = resoudreDecisionRevue({
    decision: "illisible",
    interpretation: null,
    montantSaisi: "100",
    citationSaisie: "x",
  });
  assert.equal(r.montant, null);
  assert.equal(r.citation, null);
});
