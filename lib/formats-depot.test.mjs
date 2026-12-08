import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assainirNomFichier,
  detecterFormat,
  motifFichierDangereux,
  mimeStockageSur,
  zipSembleDangereux,
  normaliserPourLecture,
  choisirCorpsTelechargement,
  formatDepotClientAccepte,
  messageFormatDepotRefuse,
} from "./formats-depot.ts";

function png1x1() {
  return Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489"
    + "0000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082",
    "hex",
  );
}

describe("assainirNomFichier", () => {
  it("retire les chemins et caractères de contrôle", () => {
    assert.equal(assainirNomFichier("../../etc/passwd\u0000.pdf"), "passwd.pdf");
    assert.ok(assainirNomFichier("bulletin salaire (1).PDF").includes("bulletin"));
  });
});

describe("detecterFormat + blocklist", () => {
  it("détecte PDF / JPEG / PNG par magic bytes", () => {
    assert.equal(detecterFormat(Buffer.from("%PDF-1.4\n")).famille, "pdf");
    assert.equal(detecterFormat(Buffer.from([0xff, 0xd8, 0xff, 0xe0])).famille, "jpeg");
    assert.equal(detecterFormat(png1x1()).famille, "png");
  });

  it("détecte WEBP et ZIP OOXML", () => {
    const webp = Buffer.alloc(16, 0);
    webp.write("RIFF", 0);
    webp.writeUInt32LE(8, 4);
    webp.write("WEBP", 8);
    assert.equal(detecterFormat(webp).famille, "webp");

    const docx = Buffer.from("PK\u0003\u0004....word/document.xml");
    assert.equal(detecterFormat(docx, "piece.docx").famille, "office_ouvert");
  });

  it("refuse MZ / ELF / extensions dangereuses", () => {
    assert.match(motifFichierDangereux(Buffer.from([0x4d, 0x5a, 0x90, 0x00]), "x.bin") ?? "", /Exécutable|exécutable/i);
    assert.match(motifFichierDangereux(Buffer.from([0x7f, 0x45, 0x4c, 0x46]), "a.out") ?? "", /ELF/);
    assert.match(motifFichierDangereux(Buffer.from("echo"), "run.sh") ?? "", /script|exécutable/i);
  });

  it("force octet-stream pour HTML/SVG", () => {
    assert.equal(
      mimeStockageSur({ famille: "inconnu", mime: "text/html", extension: "html" }),
      "application/octet-stream",
    );
  });

  it("JACQ-97 : dépôt client limité à PDF / JPEG / PNG", () => {
    assert.equal(formatDepotClientAccepte(detecterFormat(Buffer.from("%PDF-1.4\n"))), true);
    assert.equal(formatDepotClientAccepte(detecterFormat(png1x1())), true);
    const webp = Buffer.alloc(16, 0);
    webp.write("RIFF", 0);
    webp.writeUInt32LE(8, 4);
    webp.write("WEBP", 8);
    assert.equal(formatDepotClientAccepte(detecterFormat(webp)), false);
    assert.equal(formatDepotClientAccepte(detecterFormat(Buffer.from("PK\u0003\u0004....word/"), "x.docx")), false);
    assert.match(messageFormatDepotRefuse, /PDF, JPEG ou PNG/);
  });
});

describe("zipSembleDangereux", () => {
  it("signale un local header avec taille décompressée énorme", () => {
    const buf = Buffer.alloc(40, 0);
    buf.writeUInt32LE(0x04034b50, 0);
    buf.writeUInt32LE(100, 18);
    buf.writeUInt32LE(80 * 1024 * 1024, 22);
    buf.writeUInt16LE(0, 26);
    buf.writeUInt16LE(0, 28);
    assert.equal(zipSembleDangereux(buf), true);
  });

  it("s’applique aussi aux OOXML (office_ouvert = PK)", () => {
    const buf = Buffer.alloc(80, 0);
    buf.writeUInt32LE(0x04034b50, 0);
    buf.write("word/document.xml", 30);
    buf.writeUInt32LE(50, 18);
    buf.writeUInt32LE(80 * 1024 * 1024, 22);
    buf.writeUInt16LE(17, 26);
    buf.writeUInt16LE(0, 28);
    assert.equal(detecterFormat(buf, "bomb.docx").famille, "office_ouvert");
    assert.equal(zipSembleDangereux(buf), true);
  });

  it("refuse les entrées avec data descriptor (GP bit 3)", () => {
    const buf = Buffer.alloc(40, 0);
    buf.writeUInt32LE(0x04034b50, 0);
    buf.writeUInt16LE(0x0008, 6); // data descriptor
    buf.writeUInt32LE(0, 18);
    buf.writeUInt32LE(0, 22);
    buf.writeUInt16LE(4, 26);
    buf.write("evil", 30);
    assert.equal(zipSembleDangereux(buf), true);
  });

  it("refuse trop d’entrées locales (pas de plafond silencieux)", () => {
    const entree = Buffer.alloc(30, 0);
    entree.writeUInt32LE(0x04034b50, 0);
    entree.writeUInt32LE(0, 18); // comp
    entree.writeUInt32LE(1, 22); // uncomp
    const buf = Buffer.concat(Array.from({ length: 2_001 }, () => entree));
    assert.equal(zipSembleDangereux(buf), true);
  });
});

describe("normaliserPourLecture", () => {
  it("laisse PDF et PNG lisibles sans conversion", async () => {
    const pdf = await normaliserPourLecture(Buffer.from("%PDF-1.4\nfictif"), "a.pdf");
    assert.equal(pdf.statut, "lisible");
    assert.equal(pdf.mediaLecture, "application/pdf");

    const png = await normaliserPourLecture(png1x1(), "a.png");
    assert.equal(png.statut, "lisible");
    assert.equal(png.mediaLecture, "image/png");
  });

  it("convertit du texte en PDF", async () => {
    const texte = await normaliserPourLecture(Buffer.from("Bulletin fictif Camille Martin\nNET 1000"), "note.txt");
    assert.equal(texte.statut, "converti");
    assert.equal(texte.mediaLecture, "application/pdf");
    assert.ok(texte.contenuLecture?.subarray(0, 5).toString().startsWith("%PDF"));
  });

  it("marque ZIP / email en manuel (acceptés, non lus auto)", async () => {
    const zip = Buffer.from("PK\u0003\u0004....");
    const r = await normaliserPourLecture(zip, "pieces.zip");
    assert.equal(r.statut, "manuel");
    assert.equal(r.contenuLecture, null);

    const eml = await normaliserPourLecture(
      Buffer.from("From: demo@example.test\nSubject: fictif\n\nBonjour\n"),
      "mail.eml",
    );
    assert.equal(eml.statut, "manuel");
  });

  it("convertit WEBP via sharp quand possible", async () => {
    const sharp = (await import("sharp")).default;
    const webp = await sharp({
      create: { width: 8, height: 8, channels: 3, background: { r: 200, g: 200, b: 200 } },
    }).webp().toBuffer();
    const r = await normaliserPourLecture(webp, "scan.webp");
    assert.equal(r.format.famille, "webp");
    assert.equal(r.statut, "converti");
    assert.equal(r.mediaLecture, "image/png");
  });
});

describe("choisirCorpsTelechargement", () => {
  const original = Buffer.from("ORIGINAL");
  const lecture = Buffer.from("%PDF-lecture");

  it("sert la copie lecture par défaut si présente", () => {
    const choix = choisirCorpsTelechargement({
      original: false,
      contenu: original,
      mediaType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      contenuLecture: lecture,
      mediaLecture: "application/pdf",
    });
    assert.equal(choix.viaLecture, true);
    assert.equal(choix.corps, lecture);
    assert.equal(choix.media, "application/pdf");
    assert.equal(choix.previsualisable, true);
  });

  it("sert l’original si ?original ou sans copie lecture", () => {
    const force = choisirCorpsTelechargement({
      original: true,
      contenu: original,
      mediaType: "application/zip",
      contenuLecture: lecture,
      mediaLecture: "application/pdf",
    });
    assert.equal(force.viaLecture, false);
    assert.equal(force.corps, original);
    assert.equal(force.previsualisable, false);

    const manuel = choisirCorpsTelechargement({
      original: false,
      contenu: original,
      mediaType: "application/zip",
      contenuLecture: null,
      mediaLecture: null,
    });
    assert.equal(manuel.viaLecture, false);
    assert.equal(manuel.corps, original);
  });
});
