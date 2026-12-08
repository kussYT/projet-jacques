/** Détection / blocage / normalisation formats dépôt (JACQ-90+). Données fictives uniquement. */

import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

export type FamilleFormat =
  | "pdf"
  | "jpeg"
  | "png"
  | "webp"
  | "gif"
  | "tiff"
  | "heic"
  | "texte"
  | "csv"
  | "rtf"
  | "office_ouvert"
  | "office_ancien"
  | "zip"
  | "email"
  | "inconnu";

export type FormatDetecte = {
  famille: FamilleFormat;
  mime: string;
  extension: string;
};

/** Formats autorisés pour le dépôt client (demande Marius / JACQ-97). */
export const FAMILLES_DEPOT_CLIENT: ReadonlySet<FamilleFormat> = new Set(["pdf", "jpeg", "png"]);

export const LIBELLE_FORMATS_DEPOT = "PDF, JPEG ou PNG";

export const messageFormatDepotRefuse =
  `Format non accepté. Envoie un fichier ${LIBELLE_FORMATS_DEPOT} uniquement.`;

/** Garde dépôt client : seuls PDF / JPEG / PNG passent (normalisation PR #21 conservée hors filtre). */
export function formatDepotClientAccepte(format: FormatDetecte): boolean {
  return FAMILLES_DEPOT_CLIENT.has(format.famille);
}

export type StatutLecture = "lisible" | "converti" | "manuel";

export type ResultatNormalisation = {
  format: FormatDetecte;
  contenuLecture: Buffer | null;
  mediaLecture: string | null;
  statut: StatutLecture;
  detail: string | null;
};

export const messageLectureManuelle = "Non lisible automatiquement, à traiter à la main";

const TIMEOUT_CONVERSION_MS = 45_000;
const LIMITE_PIXELS = 24_000_000;

const EXTENSIONS_BLOQUEES = new Set([
  "exe", "dll", "com", "scr", "msi", "msp", "cpl", "sys", "drv",
  "bat", "cmd", "ps1", "psm1", "vbs", "vbe", "js", "jse", "mjs", "cjs",
  "wsf", "wsh", "hta", "jar", "war", "apk", "dmg", "pkg", "deb", "rpm",
  "sh", "bash", "zsh", "csh", "ksh", "run", "bin", "so", "dylib",
  "php", "phtml", "asp", "aspx", "cgi", "pl", "py", "rb",
]);

const MIME_DANGEREUX_SERVICE = new Set([
  "text/html",
  "application/xhtml+xml",
  "image/svg+xml",
]);

function extensionDe(nom: string) {
  const base = nom.split(/[/\\]/).pop() ?? nom;
  const point = base.lastIndexOf(".");
  if (point < 0 || point === base.length - 1) return "";
  return base.slice(point + 1).toLowerCase();
}

export function assainirNomFichier(nom: string) {
  const base = (nom.split(/[/\\]/).pop() ?? "fichier")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[^\p{L}\p{N} ._()'’\-]+/gu, "_")
    .replace(/_+/g, "_")
    .replace(/^[.\s]+|[.\s]+$/g, "")
    .slice(0, 180);
  return base || "fichier";
}

function commencePar(buf: Buffer, octets: number[] | string) {
  if (typeof octets === "string") {
    return buf.subarray(0, octets.length).toString("latin1") === octets;
  }
  if (buf.length < octets.length) return false;
  return octets.every((v, i) => buf[i] === v);
}

function asciiUpper(buf: Buffer, debut: number, fin: number) {
  return buf.subarray(debut, fin).toString("ascii").toUpperCase();
}

/** Magic bytes prioritaires sur l’extension déclarée. */
export function detecterFormat(contenu: Buffer, nom = ""): FormatDetecte {
  const ext = extensionDe(nom);

  if (commencePar(contenu, "%PDF-")) {
    return { famille: "pdf", mime: "application/pdf", extension: "pdf" };
  }
  if (commencePar(contenu, [0xff, 0xd8, 0xff])) {
    return { famille: "jpeg", mime: "image/jpeg", extension: "jpg" };
  }
  if (commencePar(contenu, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { famille: "png", mime: "image/png", extension: "png" };
  }
  if (contenu.length >= 12 && asciiUpper(contenu, 0, 4) === "RIFF" && asciiUpper(contenu, 8, 12) === "WEBP") {
    return { famille: "webp", mime: "image/webp", extension: "webp" };
  }
  if (commencePar(contenu, "GIF87a") || commencePar(contenu, "GIF89a")) {
    return { famille: "gif", mime: "image/gif", extension: "gif" };
  }
  if (
    commencePar(contenu, [0x49, 0x49, 0x2a, 0x00])
    || commencePar(contenu, [0x4d, 0x4d, 0x00, 0x2a])
  ) {
    return { famille: "tiff", mime: "image/tiff", extension: "tiff" };
  }
  if (contenu.length >= 12 && asciiUpper(contenu, 4, 8) === "FTYP") {
    const marque = asciiUpper(contenu, 8, 12);
    if (["HEIC", "HEIX", "HEIM", "HEIS", "HEIF", "MIF1", "MSF1", "AVIF"].includes(marque)) {
      return { famille: "heic", mime: "image/heic", extension: "heic" };
    }
  }
  if (commencePar(contenu, "{\\rtf")) {
    return { famille: "rtf", mime: "application/rtf", extension: "rtf" };
  }
  if (commencePar(contenu, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
    if (ext === "msg") return { famille: "email", mime: "application/vnd.ms-outlook", extension: "msg" };
    if (ext === "xls") {
      return { famille: "office_ancien", mime: "application/vnd.ms-excel", extension: "xls" };
    }
    return { famille: "office_ancien", mime: "application/msword", extension: "doc" };
  }
  if (commencePar(contenu, [0x50, 0x4b, 0x03, 0x04]) || commencePar(contenu, [0x50, 0x4b, 0x05, 0x06])) {
    const echantillon = contenu.subarray(0, Math.min(contenu.length, 8192)).toString("latin1");
    if (echantillon.includes("word/")) {
      return {
        famille: "office_ouvert",
        mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        extension: "docx",
      };
    }
    if (echantillon.includes("xl/")) {
      return {
        famille: "office_ouvert",
        mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        extension: "xlsx",
      };
    }
    if (echantillon.includes("mimetypeapplication/vnd.oasis.opendocument")) {
      if (echantillon.includes("opendocument.spreadsheet")) {
        return { famille: "office_ouvert", mime: "application/vnd.oasis.opendocument.spreadsheet", extension: "ods" };
      }
      return { famille: "office_ouvert", mime: "application/vnd.oasis.opendocument.text", extension: "odt" };
    }
    return { famille: "zip", mime: "application/zip", extension: "zip" };
  }
  const tete = contenu.subarray(0, Math.min(contenu.length, 512)).toString("utf8");
  if (/^(From:|Return-Path:|Received:|MIME-Version:|Subject:)/im.test(tete)) {
    return { famille: "email", mime: "message/rfc822", extension: "eml" };
  }

  if (ext === "csv" || (ext === "txt" && tete.includes(";"))) {
    return { famille: "csv", mime: "text/csv", extension: "csv" };
  }
  if (ext === "txt" || estTexteProbable(contenu)) {
    return { famille: "texte", mime: "text/plain", extension: "txt" };
  }
  if (ext === "csv") return { famille: "csv", mime: "text/csv", extension: "csv" };

  return {
    famille: "inconnu",
    mime: "application/octet-stream",
    extension: ext || "bin",
  };
}

function estTexteProbable(contenu: Buffer) {
  if (!contenu.length) return false;
  const echantillon = contenu.subarray(0, Math.min(contenu.length, 4096));
  let controlles = 0;
  for (const octet of echantillon) {
    if (octet === 0) return false;
    if (octet < 9 || (octet > 13 && octet < 32)) controlles += 1;
  }
  return controlles / echantillon.length < 0.02;
}

export function motifFichierDangereux(contenu: Buffer, nom: string): string | null {
  const ext = extensionDe(nom);
  if (EXTENSIONS_BLOQUEES.has(ext)) {
    return "Ce type de fichier (exécutable ou script) n’est pas autorisé.";
  }
  if (commencePar(contenu, [0x4d, 0x5a])) return "Exécutable Windows détecté — dépôt refusé.";
  if (commencePar(contenu, [0x7f, 0x45, 0x4c, 0x46])) return "Binaire ELF détecté — dépôt refusé.";
  if (
    commencePar(contenu, [0xca, 0xfe, 0xba, 0xbe])
    || commencePar(contenu, [0xcf, 0xfa, 0xed, 0xfe])
    || commencePar(contenu, [0xce, 0xfa, 0xed, 0xfe])
  ) {
    return "Binaire Mach-O détecté — dépôt refusé.";
  }
  const debut = contenu.subarray(0, Math.min(contenu.length, 128)).toString("utf8");
  if (/^#!\s*\//.test(debut) && EXTENSIONS_BLOQUEES.has(ext || "sh")) {
    return "Script exécutable détecté — dépôt refusé.";
  }
  return null;
}

export function mimeStockageSur(format: FormatDetecte): string {
  if (MIME_DANGEREUX_SERVICE.has(format.mime)) return "application/octet-stream";
  return format.mime;
}

/** Plafond d’entrées locales scannées (fichier ≤10 Mo) — au-delà = refuse. */
const ZIP_MAX_ENTREES = 2_000;

export function zipSembleDangereux(contenu: Buffer): boolean {
  if (contenu.length < 30) return false;
  let offset = 0;
  let fichiers = 0;
  let declare = 0;
  while (offset + 30 <= contenu.length) {
    if (contenu[offset] !== 0x50 || contenu[offset + 1] !== 0x4b) break;
    if (contenu[offset + 2] !== 0x03 || contenu[offset + 3] !== 0x04) break;
    if (fichiers >= ZIP_MAX_ENTREES) return true;
    const flags = contenu.readUInt16LE(offset + 6);
    const comp = contenu.readUInt32LE(offset + 18);
    const uncomp = contenu.readUInt32LE(offset + 22);
    const nameLen = contenu.readUInt16LE(offset + 26);
    const extraLen = contenu.readUInt16LE(offset + 28);
    // GP bit 3 = data descriptor : tailles locales à 0 → on refuse (contourne le ratio).
    if (flags & 0x0008) return true;
    if (comp === 0 && uncomp === 0 && nameLen > 0) return true;
    declare += uncomp;
    fichiers += 1;
    if (uncomp > 50 * 1024 * 1024) return true;
    if (comp > 0 && uncomp / comp > 100 && uncomp > 10 * 1024 * 1024) return true;
    const suivant = offset + 30 + nameLen + extraLen + comp;
    if (suivant <= offset || suivant > contenu.length) return true;
    offset = suivant;
  }
  // Encore un local header après la limite → membres non scannés.
  if (
    fichiers >= ZIP_MAX_ENTREES
    && offset + 4 <= contenu.length
    && contenu[offset] === 0x50
    && contenu[offset + 1] === 0x4b
    && contenu[offset + 2] === 0x03
    && contenu[offset + 3] === 0x04
  ) {
    return true;
  }
  return declare > 200 * 1024 * 1024;
}

function pdfDepuisTexte(texte: string): Buffer {
  const propre = texte
    .replace(/\r\n/g, "\n")
    .replace(/[^\x09\x0a\x0d\x20-\x7e\u00a0-\u00ff]/g, "?")
    .slice(0, 40_000);
  const lignes = propre.split("\n").slice(0, 80);
  const escape = (s: string) => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const ops = ["BT", "/F1 10 Tf", "50 780 Td", "12 TL"];
  for (const ligne of lignes) {
    ops.push(`(${escape(ligne.slice(0, 110))}) Tj`, "T*");
  }
  ops.push("ET");
  const stream = ops.join("\n");
  const objets = [
    "1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n",
    "2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n",
    "3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources<< /Font<< /F1 5 0 R >> >> >>endobj\n",
    `4 0 obj<< /Length ${Buffer.byteLength(stream)} >>stream\n${stream}\nendstream\nendobj\n`,
    "5 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>endobj\n",
  ];
  let corps = "%PDF-1.4\n";
  const offsets = [0];
  for (const objet of objets) {
    offsets.push(Buffer.byteLength(corps));
    corps += objet;
  }
  const xref = offsets.length - 1;
  const startxref = Buffer.byteLength(corps);
  let xrefTable = `xref\n0 ${xref + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= xref; i++) {
    xrefTable += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  corps += `${xrefTable}trailer<< /Size ${xref + 1} /Root 1 0 R >>\nstartxref\n${startxref}\n%%EOF\n`;
  return Buffer.from(corps, "latin1");
}

async function commandeDansPath(cmd: string): Promise<boolean> {
  try {
    await new Promise<void>((resolve, reject) => {
      const enfant = spawn("which", [cmd], { stdio: ["ignore", "pipe", "ignore"] });
      let out = "";
      enfant.stdout?.on("data", (c: Buffer) => { out += c.toString(); });
      enfant.on("error", reject);
      enfant.on("close", (code) => (code === 0 && out.trim() ? resolve() : reject(new Error("absent"))));
    });
    return true;
  } catch {
    return false;
  }
}

async function trouverLibreOffice(): Promise<string | null> {
  for (const candidat of ["soffice", "libreoffice"]) {
    if (await commandeDansPath(candidat)) return candidat;
  }
  return null;
}

/** Env minimal — ne pas hériter process.env (secrets / URL internes). */
function envConversionLibreOffice(cwd: string): NodeJS.ProcessEnv {
  return {
    NODE_ENV: "production",
    PATH: "/usr/local/bin:/usr/bin:/bin",
    HOME: cwd,
    LANG: "C",
    LC_ALL: "C",
    TMPDIR: cwd,
    TEMP: cwd,
    TMP: cwd,
    SAL_DISABLE_OPENCL: "1",
    SAL_NOOPENGL: "1",
  };
}

function tuerGroupeProcessus(pid: number | undefined) {
  if (!pid) return;
  try {
    process.kill(-pid, "SIGKILL");
  } catch {
    try { process.kill(pid, "SIGKILL"); } catch { /* déjà mort */ }
  }
}

function lancerLimite(
  commande: string,
  args: string[],
  options: { cwd: string; timeoutMs: number },
): Promise<{ code: number | null; stderr: string }> {
  return new Promise((resolve, reject) => {
    // detached → nouveau groupe de processus : le timeout tue soffice.bin enfants aussi.
    const enfant = spawn(commande, args, {
      cwd: options.cwd,
      env: envConversionLibreOffice(options.cwd),
      stdio: ["ignore", "ignore", "pipe"] as const,
      detached: true,
    });
    let stderr = "";
    let termine = false;
    const timer = setTimeout(() => {
      if (termine) return;
      tuerGroupeProcessus(enfant.pid);
      reject(new Error("timeout conversion"));
    }, options.timeoutMs);
    enfant.stderr?.on("data", (c: Buffer) => {
      stderr += c.toString();
      if (stderr.length > 8_000) stderr = stderr.slice(-8_000);
    });
    enfant.on("error", (err: Error) => {
      clearTimeout(timer);
      termine = true;
      reject(err);
    });
    enfant.on("close", (code: number | null) => {
      clearTimeout(timer);
      termine = true;
      resolve({ code, stderr });
    });
  });
}

let cacheBwrap: boolean | null = null;

async function sondeOk(commande: string, args: string[]): Promise<boolean> {
  try {
    const { code } = await lancerLimite(commande, args, { cwd: tmpdir(), timeoutMs: 3_000 });
    return code === 0;
  } catch {
    return false;
  }
}

/**
 * Chemins en lecture seule exposés à LibreOffice dans bwrap.
 * Pas de `/` entier : évite file:// vers .env / home / autres tmp.
 */
const BWRAP_RO_BINDS = [
  "/usr",
  "/lib",
  "/lib64",
  "/bin",
  "/sbin",
  "/etc/fonts",
  "/etc/libreoffice",
  "/etc/papersize",
  "/etc/passwd",
  "/etc/group",
  "/etc/nsswitch.conf",
  "/etc/localtime",
  "/var/cache/fontconfig",
] as const;

/** bubblewrap avec jail FS minimal + sans réseau. */
async function bwrapDisponible(): Promise<boolean> {
  if (cacheBwrap !== null) return cacheBwrap;
  if (!(await commandeDansPath("bwrap"))) {
    cacheBwrap = false;
    return false;
  }
  cacheBwrap = await sondeOk("bwrap", [
    "--unshare-net",
    "--ro-bind-try", "/usr", "/usr",
    "--ro-bind-try", "/bin", "/bin",
    "--dev", "/dev",
    "true",
  ]);
  return cacheBwrap;
}

async function ecrireProfilLibreOffice(profileRoot: string) {
  const userDir = join(profileRoot, "user");
  await mkdir(userDir, { recursive: true });
  // Macros désactivées (niveau très élevé) — réduit l’exécution de code embarqué.
  await writeFile(
    join(userDir, "registrymodifications.xcu"),
    `<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <item oor:path="/org.openoffice.Office.Common/Security/Scripting">
    <prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop>
  </item>
</oor:items>
`,
    "utf8",
  );
}

type LancementIsole = { commande: string; args: string[] };

function argsBwrapLibreOffice(bin: string, loArgs: string[], dossier: string): string[] {
  const binds: string[] = [];
  for (const chemin of BWRAP_RO_BINDS) {
    binds.push("--ro-bind-try", chemin, chemin);
  }
  return [
    "--die-with-parent",
    "--new-session",
    "--unshare-net",
    "--unshare-pid",
    ...binds,
    "--dev", "/dev",
    "--proc", "/proc",
    "--tmpfs", "/tmp",
    "--tmpfs", "/home",
    "--tmpfs", "/root",
    "--tmpfs", "/var/tmp",
    "--bind", dossier, dossier,
    "--chdir", dossier,
    bin,
    ...loArgs,
  ];
}

async function lancementLibreOfficeIsole(
  bin: string,
  loArgs: string[],
  dossier: string,
): Promise<LancementIsole | null> {
  // Uniquement bwrap avec FS minimal — pas de fallback unshare (file:// hôte).
  if (!(await bwrapDisponible())) return null;
  return { commande: "bwrap", args: argsBwrapLibreOffice(bin, loArgs, dossier) };
}

async function convertirOfficeEnPdf(contenu: Buffer, extension: string): Promise<Buffer | null> {
  const bin = await trouverLibreOffice();
  if (!bin) return null;
  const dossier = await mkdtemp(join(tmpdir(), "jacques-conv-"));
  try {
    const profile = join(dossier, "lo-profile");
    await ecrireProfilLibreOffice(profile);
    const source = join(dossier, `source.${extension}`);
    await writeFile(source, contenu);
    const loArgs = [
      `-env:UserInstallation=${pathToFileURL(profile).href}`,
      "--headless",
      "--nologo",
      "--nolockcheck",
      "--nodefault",
      "--norestore",
      "--nofirststartwizard",
      "--convert-to", "pdf",
      "--outdir", dossier,
      source,
    ];
    const lance = await lancementLibreOfficeIsole(bin, loArgs, dossier);
    // Sans bwrap (jail FS) : pas de conversion — statut manuel côté appelant.
    if (!lance) return null;
    await lancerLimite(lance.commande, lance.args, { cwd: dossier, timeoutMs: TIMEOUT_CONVERSION_MS });
    const pdf = await readFile(join(dossier, "source.pdf"));
    if (!pdf.subarray(0, 5).toString().startsWith("%PDF")) return null;
    return pdf;
  } catch {
    return null;
  } finally {
    await rm(dossier, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function imageVersPng(contenu: Buffer): Promise<Buffer | null> {
  try {
    return await sharp(contenu, { limitInputPixels: LIMITE_PIXELS, failOn: "error", animated: false })
      .rotate()
      .png()
      .toBuffer();
  } catch {
    return null;
  }
}

function manuel(format: FormatDetecte, detail = messageLectureManuelle): ResultatNormalisation {
  return {
    format,
    contenuLecture: null,
    mediaLecture: null,
    statut: "manuel",
    detail,
  };
}

const FAMILLES_IMAGE: FamilleFormat[] = ["jpeg", "png", "webp", "gif", "tiff", "heic"];
const FAMILLES_OFFICE: FamilleFormat[] = ["office_ouvert", "office_ancien", "rtf"];

/**
 * Normalise un fichier accepté vers PDF/PNG pour le pipeline existant.
 * L’original reste côté appelant ; ici on ne produit que la copie de lecture.
 */
export async function normaliserPourLecture(
  contenu: Buffer,
  nom: string,
): Promise<ResultatNormalisation> {
  const format = detecterFormat(contenu, nom);

  if (format.famille === "zip") return manuel(format);

  if (format.famille === "pdf") {
    return {
      format,
      contenuLecture: contenu,
      mediaLecture: "application/pdf",
      statut: "lisible",
      detail: null,
    };
  }

  if (format.famille === "jpeg" || format.famille === "png") {
    return {
      format,
      contenuLecture: contenu,
      mediaLecture: format.mime,
      statut: "lisible",
      detail: null,
    };
  }

  if (FAMILLES_IMAGE.includes(format.famille)) {
    const png = await imageVersPng(contenu);
    if (png) {
      return {
        format,
        contenuLecture: png,
        mediaLecture: "image/png",
        statut: "converti",
        detail: `Converti depuis ${format.extension.toUpperCase()}`,
      };
    }
    return manuel(format);
  }

  if (format.famille === "texte" || format.famille === "csv") {
    return {
      format,
      contenuLecture: pdfDepuisTexte(contenu.toString("utf8")),
      mediaLecture: "application/pdf",
      statut: "converti",
      detail: `Texte encapsulé en PDF (${format.extension})`,
    };
  }

  if (FAMILLES_OFFICE.includes(format.famille)) {
    const pdf = await convertirOfficeEnPdf(contenu, format.extension);
    if (pdf) {
      return {
        format,
        contenuLecture: pdf,
        mediaLecture: "application/pdf",
        statut: "converti",
        detail: `Converti via LibreOffice (${format.extension})`,
      };
    }
    return manuel(format, `${messageLectureManuelle} (LibreOffice indisponible ou conversion échouée)`);
  }

  if (format.famille === "email") return manuel(format);

  return manuel(format);
}

/** Choix du corps servi au téléchargement (après contrôle droits). */
export function choisirCorpsTelechargement(opts: {
  original: boolean;
  contenu: Buffer;
  mediaType: string;
  contenuLecture: Buffer | null | undefined;
  mediaLecture: string | null | undefined;
}) {
  const utiliserLecture = !opts.original && opts.contenuLecture && opts.mediaLecture;
  const media = String(utiliserLecture ? opts.mediaLecture : opts.mediaType || "application/octet-stream");
  const previsualisable = media === "application/pdf" || media.startsWith("image/");
  return {
    corps: utiliserLecture ? opts.contenuLecture! : opts.contenu,
    media,
    previsualisable,
    viaLecture: Boolean(utiliserLecture),
  };
}
