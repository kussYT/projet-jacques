import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { lireChamps } from "./lecture-dossier.ts";
import {
  documenter,
  validerReponseIa,
  reconcilierPage,
  doubleLecturePage,
  lireConfigOllama,
  urlOllamaLocale,
  creerFileOllama,
} from "./double-lecture.ts";
import { recouperDossier } from "./recoupement-dossier.ts";

const bulletinFictif = `BULLETIN DE PAIE
SALARIE : Camille Martin
PERIODE : 12/2025
NET A PAYER AVANT IMPOT : 2 450,00
NET A PAYER : 2 200,00
NET IMPOSABLE : 2 480,00
CUMUL ANNUEL : 29 760,00
`;

describe("ollama-config", () => {
  it("refuse les URL non locales", () => {
    assert.equal(urlOllamaLocale("http://evil.example/ollama"), null);
    assert.equal(urlOllamaLocale("http://127.0.0.1:11434"), "http://127.0.0.1:11434");
    assert.equal(urlOllamaLocale("http://localhost:11434"), "http://localhost:11434");
  });

  it("désactive sans modèle", () => {
    const prev = process.env.OLLAMA_MODELE_DOCUMENTS;
    const prevDl = process.env.OLLAMA_DOUBLE_LECTURE;
    delete process.env.OLLAMA_MODELE_DOCUMENTS;
    process.env.OLLAMA_DOUBLE_LECTURE = "1";
    assert.equal(lireConfigOllama().active, false);
    if (prev === undefined) delete process.env.OLLAMA_MODELE_DOCUMENTS;
    else process.env.OLLAMA_MODELE_DOCUMENTS = prev;
    if (prevDl === undefined) delete process.env.OLLAMA_DOUBLE_LECTURE;
    else process.env.OLLAMA_DOUBLE_LECTURE = prevDl;
  });

  it("file d’attente sérialise", async () => {
    const file = creerFileOllama(1);
    const ordre = [];
    await Promise.all([
      file.executer(async () => { ordre.push("a-start"); await new Promise((r) => setTimeout(r, 20)); ordre.push("a-end"); }),
      file.executer(async () => { ordre.push("b-start"); ordre.push("b-end"); }),
    ]);
    assert.deepEqual(ordre, ["a-start", "a-end", "b-start", "b-end"]);
  });
});

describe("validation schéma IA", () => {
  it("accepte un JSON bulletin fictif", () => {
    const champs = validerReponseIa("bulletin", {
      titulaire: "Camille Martin",
      mois: "2025-12",
      netVerse: 220000,
      netAvantImpot: 245000,
      netImposable: 248000,
      cumulAnnuel: 2976000,
    });
    assert.ok(champs);
    assert.equal(champs.titulaire, "Camille Martin");
    assert.equal(champs.netAvantImpot, 245000);
  });

  it("rejette montant fiscal non numérique vers null", () => {
    const champs = validerReponseIa("fiscal", {
      titulaire: "Camille Martin",
      revenuFiscalReference: "pas-un-nombre",
      revenusGlobaux: null,
      anneeFiscale: 2024,
      netImposable: null,
    });
    assert.equal(champs.revenuFiscalReference, null);
  });
});

describe("réconciliation", () => {
  it("accord script/IA → confiance haute, conserve script", () => {
    const script = lireChamps(bulletinFictif, 1, "PDF", { typePiece: "bulletin" });
    const page = reconcilierPage(script, documenter(bulletinFictif,"bulletin",{
        titulaire: "Camille Martin",
        mois: script.mois,
        netVerse: script.netVerse,
        netAvantImpot: script.netAvantImpot,
        netImposable: script.netImposable,
        cumulAnnuel: script.cumulAnnuel,
    }));
    const accords = page.doubleLecture.champs.filter((c) => c.statut === "accord");
    assert.ok(accords.length >= 3);
    assert.equal(accords.find(c=>c.champ==="netImposable").preuve.periode,"2025-12");
    assert.ok(accords.every((c) => c.confiance === "haute"));
  });

  it("désaccord : conserve script, signale le champ", () => {
    const script = lireChamps(bulletinFictif, 1, "PDF", { typePiece: "bulletin" });
    const page = reconcilierPage(script, {
      etat: "lu",
      champs: {
        titulaire: "Camille Martin",
        mois: script.mois,
        netVerse: 999999,
        netAvantImpot: script.netAvantImpot,
        netImposable: script.netImposable,
        cumulAnnuel: script.cumulAnnuel,
      },
    });
    const net = page.doubleLecture.champs.find((c) => c.champ === "netVerse");
    assert.equal(net.statut, "desaccord");
    assert.equal(net.valeur, script.netVerse);
    assert.ok(page.champsManquants?.includes("netVerse"));
  });

  it("IA seule : conserver la suggestion sans renseigner le dossier", () => {
    const script = lireChamps("BULLETIN DE PAIE\nPERIODE : 01/2025\n", 1, "PDF", { typePiece: "bulletin" });
    assert.equal(script.titulaire, null);
    const page = reconcilierPage(script, {
      etat: "lu",
      champs: {
        titulaire: "Alex Dupont",
        mois: "2025-01",
        netVerse: null,
        netAvantImpot: 2100,
        netImposable: null,
        cumulAnnuel: null,
      },
    });
    assert.equal(page.titulaire, null);
    assert.equal(page.netAvantImpot, null);
    assert.ok(page.champsManquants.includes("netAvantImpot"));
    const t = page.doubleLecture.champs.find((c) => c.champ === "titulaire");
    assert.equal(t.statut, "ia_seule");
    assert.equal(t.valeur, null);
    assert.equal(t.ia, "Alex Dupont");
    assert.equal(t.confiance, "a_verifier");
  });
});

describe("double lecture mockée (CI)", () => {
  it("ne contacte pas le réseau si iaMock fourni", async () => {
    const script = lireChamps(bulletinFictif, 1, "PDF", { typePiece: "bulletin" });
    let fetchAppele = false;
    const page = await doubleLecturePage({
      pageScript: script,
      texte: bulletinFictif,
      type: "bulletin",
      config: { active: true, url: "http://127.0.0.1:9", modele: "mock", timeoutMs: 1000, concurrence: 1 },
      fetchImpl: async () => { fetchAppele = true; throw new Error("réseau interdit"); },
      iaMock: {
        etat: "lu",
        champs: {
          titulaire: "Camille Martin",
          mois: "2025-12",
          netVerse: script.netVerse,
          netAvantImpot: script.netAvantImpot,
          netImposable: script.netImposable,
          cumulAnnuel: script.cumulAnnuel,
        },
      },
    });
    assert.equal(fetchAppele, false);
    assert.ok(page.doubleLecture.champs.some((c) => c.statut === "accord"));
  });

  it("repli propre si Ollama désactivé", async () => {
    const script = lireChamps(bulletinFictif, 1, "PDF", { typePiece: "bulletin" });
    const page = await doubleLecturePage({
      pageScript: script,
      texte: bulletinFictif,
      type: "bulletin",
      config: { active: false, url: "http://127.0.0.1:11434", modele: "", timeoutMs: 1000, concurrence: 1 },
    });
    assert.equal(page.doubleLecture.iaEtat, "desactive");
    assert.equal(page.titulaire, script.titulaire);
  });
});

describe("recoupement dossier", () => {
  it("signale des titulaires divergents entre identité et fiscal", () => {
    const lot = {
      nom: "Camille Martin",
      annee: 2025,
      fichiers: [
        {
          id: "11111111-1111-1111-1111-111111111111",
          type: "identite",
          nom: "cni.pdf",
          pages: [{
            page: 1, methode: "OCR", titulaire: "Camille Martin",
            mois: null, netVerse: null, netAvantImpot: null,
          }],
        },
        {
          id: "22222222-2222-2222-2222-222222222222",
          type: "fiscal",
          nom: "avis.pdf",
          pages: [{
            page: 1, methode: "PDF", titulaire: "Jordan Leroy",
            mois: null, netVerse: null, netAvantImpot: null,
            anneeFiscale: 2024, revenuFiscalReference: 3000000,
          }],
        },
      ],
    };
    const ecarts = recouperDossier(lot);
    assert.ok(ecarts.some((e) => e.severite === "alerte" && /Titulaires divergents/.test(e.message)));
    assert.ok(ecarts.every((e) => e.preuves.every((p) => p.fichierId && p.page)));
  });

  it("signale prix compromis divergents", () => {
    const lot = {
      nom: "Camille Martin",
      annee: 2025,
      fichiers: [
        {
          id: "33333333-3333-3333-3333-333333333333",
          type: "compromis",
          nom: "compromis.pdf",
          pages: [
            {
              page: 1, methode: "PDF", titulaire: "Camille Martin",
              mois: null, netVerse: null, netAvantImpot: null, prixAcquisition: 25000000,
            },
            {
              page: 2, methode: "PDF", titulaire: "Camille Martin",
              mois: null, netVerse: null, netAvantImpot: null, prixAcquisition: 26000000,
            },
          ],
        },
      ],
    };
    const ecarts = recouperDossier(lot);
    assert.ok(ecarts.some((e) => /Prix/.test(e.message)));
  });
});
