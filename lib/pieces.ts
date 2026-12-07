import { createHash, randomUUID } from "node:crypto";
import { estFaceIdentite } from "./identite";
import { motifQualiteImage } from "./qualite-image";
import { taillePiece } from "./dossier";

const signatures = {
  "application/pdf": (b: Buffer) => b.subarray(0, 5).toString() === "%PDF-",
  "image/png": (b: Buffer) => b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a",
  "image/jpeg": (b: Buffer) => b.subarray(0, 3).toString("hex") === "ffd8ff",
};

export function hashContenu(contenu: Buffer) {
  return createHash("sha256").update(contenu).digest("hex");
}

export async function lirePiece(fichier: File, libelle: string, categorie?: string) {
  if (fichier.size > taillePiece) return { erreur: libelle + " — 10 Mo maximum." } as const;
  const contenu = Buffer.from(await fichier.arrayBuffer());
  if (!Object.hasOwn(signatures, fichier.type) || !signatures[fichier.type as keyof typeof signatures](contenu)) {
    return { erreur: libelle + " — choisis un PDF, un JPEG ou un PNG valide." } as const;
  }
  const identite = categorie !== undefined && estFaceIdentite(categorie);
  if (identite && fichier.type === "application/pdf") {
    return { erreur: libelle + " — ajoute une photo au format JPEG ou PNG." } as const;
  }
  const image = fichier.type === "image/jpeg" || fichier.type === "image/png";
  const motif = identite || image ? await motifQualiteImage(contenu) : null;
  return {
    nom: fichier.name.slice(0, 255),
    type: fichier.type,
    contenu,
    motif,
    motifLisibilite: !identite && image ? motif : null,
    hash: hashContenu(contenu),
    revision: identite ? randomUUID() : null,
  } as const;
}
