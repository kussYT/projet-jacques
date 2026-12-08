/** Constantes formats dépôt — sûres pour Client Components (pas de Node). JACQ-97. */

export const ACCEPT_DEPOT_CLIENT = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";

export const LIBELLE_FORMATS_DEPOT = "PDF, JPEG ou PNG";

export const messageFormatDepotRefuse =
  `Format non accepté. Envoie un fichier ${LIBELLE_FORMATS_DEPOT} uniquement.`;

const EXTENSIONS_OK = new Set(["pdf", "jpg", "jpeg", "png"]);

export function extensionFichierClient(nom: string) {
  const base = nom.split(/[/\\]/).pop() ?? nom;
  const point = base.lastIndexOf(".");
  if (point < 0 || point === base.length - 1) return "";
  return base.slice(point + 1).toLowerCase();
}

/** Filtre UI avant envoi — le serveur revalide via magic bytes. */
export function fichierAccepteClient(fichier: { name: string; type?: string }) {
  const ext = extensionFichierClient(fichier.name);
  if (EXTENSIONS_OK.has(ext)) return true;
  const mime = (fichier.type || "").toLowerCase();
  return mime === "application/pdf" || mime === "image/jpeg" || mime === "image/png";
}
