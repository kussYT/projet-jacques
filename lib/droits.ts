/**
 * Matrice de droits serveur — Lot 05 (JACQ-44).
 * Pure : testable sans DB. Point d’arrêt : autre cabinet / pièce via agence = refus.
 */

export const rolesAcces = {
  client: "Client",
  courtier: "Courtier",
  responsable: "Responsable cabinet",
  collaborateur: "Collaborateur cabinet",
  agence: "Agence partenaire",
} as const;

export type RoleAcces = keyof typeof rolesAcces;

export const actionsAcces = [
  "lire_dossier",
  "corriger",
  "valider",
  "mandat",
  "envoi",
  "lire_piece",
  "telecharger",
  "exporter_journal",
  "exporter_agregats",
  "voir_origine_agence",
  "gerer_cabinet",
  "relancer",
  "gerer_boite",
] as const;

export type ActionAcces = (typeof actionsAcces)[number];

export type ContexteDroit = {
  role: RoleAcces;
  cabinetId: string | null;
  agenceId: string | null;
  /** Collaborateur / invitation révoquée ou expirée. */
  revoque: boolean;
  dossierCabinetId: string | null;
  dossierAgenceId: string | null;
  /** Client propriétaire (démo : même cookie client). */
  estProprietaireClient?: boolean;
};

const CABINET = new Set<ActionAcces>([
  "lire_dossier",
  "corriger",
  "valider",
  "mandat",
  "envoi",
  "lire_piece",
  "telecharger",
  "exporter_journal",
  "voir_origine_agence",
  "relancer",
  "gerer_boite",
]);

const RESPONSABLE = new Set<ActionAcces>([
  ...CABINET,
  "exporter_agregats",
  "gerer_cabinet",
]);

/** Agence : statuts / journal filtré — jamais de pièce. */
const AGENCE = new Set<ActionAcces>(["lire_dossier", "exporter_journal"]);

export function memeCabinet(ctx: ContexteDroit): boolean {
  return Boolean(ctx.cabinetId && ctx.dossierCabinetId && ctx.cabinetId === ctx.dossierCabinetId);
}

export function memeAgence(ctx: ContexteDroit): boolean {
  return Boolean(ctx.agenceId && ctx.dossierAgenceId && ctx.agenceId === ctx.dossierAgenceId);
}

export function autoriser(ctx: ContexteDroit, action: ActionAcces): boolean {
  if (ctx.revoque) return false;

  if (ctx.role === "client") {
    if (!ctx.estProprietaireClient) return false;
    return action === "lire_dossier" || action === "envoi" || action === "lire_piece" || action === "telecharger";
  }

  if (ctx.role === "agence") {
    if (!memeAgence(ctx)) return false;
    // Point d’arrêt : zéro pièce via URL agence.
    if (action === "lire_piece" || action === "telecharger") return false;
    return AGENCE.has(action);
  }

  if (ctx.role === "responsable") {
    if (!memeCabinet(ctx) && action !== "gerer_cabinet" && action !== "exporter_agregats") return false;
    if ((action === "gerer_cabinet" || action === "exporter_agregats") && !ctx.cabinetId) return false;
    if (action === "gerer_cabinet" || action === "exporter_agregats") return true;
    return RESPONSABLE.has(action);
  }

  if (ctx.role === "courtier" || ctx.role === "collaborateur") {
    if (!memeCabinet(ctx)) return false;
    return CABINET.has(action);
  }

  return false;
}

export function motifRefus(ctx: ContexteDroit, action: ActionAcces): string {
  if (autoriser(ctx, action)) return "";
  if (ctx.revoque) return "Accès révoqué — invitation inactive.";
  if (ctx.role === "agence" && (action === "lire_piece" || action === "telecharger")) {
    return "Agence : accès aux pièces refusé (point d’arrêt).";
  }
  if ((ctx.role === "courtier" || ctx.role === "responsable" || ctx.role === "collaborateur")
    && ctx.cabinetId && ctx.dossierCabinetId && ctx.cabinetId !== ctx.dossierCabinetId) {
    return "Accès inter-cabinets refusé (point d’arrêt).";
  }
  if (ctx.role === "agence" && !memeAgence(ctx)) {
    return "Agence : dossier hors périmètre.";
  }
  return "Action non autorisée pour ce rôle.";
}
