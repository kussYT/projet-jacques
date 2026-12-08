import { createHash, randomUUID } from "node:crypto";
import { estFaceIdentite } from "./identite";
import { motifQualiteImage } from "./qualite-image";
import { taillePiece } from "./dossier";
import {
  assainirNomFichier,
  detecterFormat,
  formatDepotClientAccepte,
  messageFormatDepotRefuse,
  messageLectureManuelle,
  mimeStockageSur,
  motifFichierDangereux,
  normaliserPourLecture,
  zipSembleDangereux,
  type StatutLecture,
} from "./formats-depot";

export type PieceLue = {
  nom: string;
  /** MIME de stockage de l’original (assaini). */
  type: string;
  /** Contenu original conservé. */
  contenu: Buffer;
  /** Copie PDF/JPEG/PNG pour OCR — absente si statut manuel. */
  contenuLecture: Buffer | null;
  mediaLecture: string | null;
  statutLecture: StatutLecture;
  detailLecture: string | null;
  motif: string | null;
  motifLisibilite: string | null;
  hash: string;
  revision: string | null;
};

export function hashContenu(contenu: Buffer) {
  return createHash("sha256").update(contenu).digest("hex");
}

export async function lirePiece(fichier: File, libelle: string, categorie?: string) {
  if (fichier.size > taillePiece) return { erreur: libelle + " — 10 Mo maximum." } as const;
  if (!fichier.size) return { erreur: libelle + " — fichier vide." } as const;

  const contenu = Buffer.from(await fichier.arrayBuffer());
  const nom = assainirNomFichier(fichier.name || "fichier");
  const danger = motifFichierDangereux(contenu, nom);
  if (danger) return { erreur: `${libelle} — ${danger}` } as const;

  const format = detecterFormat(contenu, nom);
  // Dépôt client (JACQ-97) : PDF / JPEG / PNG uniquement.
  // La normalisation multi-formats (PR #21) reste en code pour lecture / conversion,
  // mais n’est plus une voie d’acceptation côté upload client.
  if (!formatDepotClientAccepte(format)) {
    return { erreur: `${libelle} — ${messageFormatDepotRefuse}` } as const;
  }
  // OOXML/ODF = ZIP : même heuristique anti-bomb avant LibreOffice.
  if ((format.famille === "zip" || format.famille === "office_ouvert") && zipSembleDangereux(contenu)) {
    return { erreur: `${libelle} — archive ZIP trop volumineuse ou suspecte (protection ZIP bomb).` } as const;
  }

  const normalisation = await normaliserPourLecture(contenu, nom);
  const identite = categorie !== undefined && estFaceIdentite(categorie);
  const mediaLecture = normalisation.mediaLecture;
  const imageLecture = mediaLecture === "image/jpeg" || mediaLecture === "image/png";
  const contenuPourQualite = imageLecture && normalisation.contenuLecture
    ? normalisation.contenuLecture
    : (format.famille === "jpeg" || format.famille === "png" ? contenu : null);
  const motifQualite = contenuPourQualite ? await motifQualiteImage(contenuPourQualite) : null;
  const motifLisibilite = normalisation.statut === "manuel"
    ? (normalisation.detail ?? messageLectureManuelle)
    : (!identite && imageLecture ? motifQualite : null);

  return {
    nom,
    type: mimeStockageSur(format),
    contenu,
    contenuLecture: normalisation.contenuLecture,
    mediaLecture: normalisation.mediaLecture,
    statutLecture: normalisation.statut,
    detailLecture: normalisation.detail,
    motif: identite ? motifQualite : null,
    motifLisibilite,
    hash: hashContenu(contenu),
    revision: identite ? randomUUID() : null,
  } satisfies PieceLue;
}
