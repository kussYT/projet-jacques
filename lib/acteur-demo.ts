/**
 * Acteurs fictifs de démo multi-cabinet (JACQ-43…50).
 * Jamais d’identités réelles. Cookie httpOnly `jacques_demo_acteur`.
 */
import { cookies } from "next/headers";
import type { RoleAcces } from "./droits";

export const COOKIE_ACTEUR = "jacques_demo_acteur";

export type ActeurDemo = {
  code: string;
  role: RoleAcces;
  label: string;
  cabinetId: string | null;
  agenceId: string | null;
  revoque: boolean;
  membreId?: string;
};

export const acteursDemo: Record<string, ActeurDemo> = {
  "client-demo": {
    code: "client-demo",
    role: "client",
    label: "Client fictif",
    cabinetId: null,
    agenceId: null,
    revoque: false,
  },
  "resp-nord": {
    code: "resp-nord",
    role: "responsable",
    label: "Responsable · Cabinet fictif Nord",
    cabinetId: "cabinet-fictif-nord",
    agenceId: null,
    revoque: false,
    membreId: "11111111-1111-4111-8111-111111111101",
  },
  "courtier-nord": {
    code: "courtier-nord",
    role: "courtier",
    label: "Courtier · Cabinet fictif Nord",
    cabinetId: "cabinet-fictif-nord",
    agenceId: null,
    revoque: false,
    membreId: "11111111-1111-4111-8111-111111111102",
  },
  "collab-nord-revoque": {
    code: "collab-nord-revoque",
    role: "collaborateur",
    label: "Collaborateur révoqué · Nord",
    cabinetId: "cabinet-fictif-nord",
    agenceId: null,
    revoque: true,
    membreId: "11111111-1111-4111-8111-111111111103",
  },
  "courtier-sud": {
    code: "courtier-sud",
    role: "courtier",
    label: "Courtier · Cabinet fictif Sud",
    cabinetId: "cabinet-fictif-sud",
    agenceId: null,
    revoque: false,
    membreId: "22222222-2222-4222-8222-222222222201",
  },
  "agence-orpi-a": {
    code: "agence-orpi-a",
    role: "agence",
    label: "Agence Orpi A fictive",
    cabinetId: "cabinet-fictif-nord",
    agenceId: "orpi-a-fictif",
    revoque: false,
  },
  "agence-orpi-b": {
    code: "agence-orpi-b",
    role: "agence",
    label: "Agence Orpi B fictive",
    cabinetId: "cabinet-fictif-nord",
    agenceId: "orpi-b-fictif",
    revoque: false,
  },
};

export function estCodeActeur(code: string): code is keyof typeof acteursDemo {
  return Object.hasOwn(acteursDemo, code);
}

export function acteurParCode(code: string | undefined | null): ActeurDemo {
  if (code && estCodeActeur(code)) return acteursDemo[code];
  return acteursDemo["courtier-nord"];
}

export async function lireActeurDemo(): Promise<ActeurDemo> {
  const jar = await cookies();
  return acteurParCode(jar.get(COOKIE_ACTEUR)?.value);
}

export async function ecrireActeurDemo(code: string) {
  if (!estCodeActeur(code)) throw new Error("Acteur démo inconnu.");
  const jar = await cookies();
  jar.set(COOKIE_ACTEUR, code, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
}

/** Parse Cookie header (route handlers / tests). */
export function acteurDepuisEnteteCookie(cookieHeader: string | null): ActeurDemo {
  if (!cookieHeader) return acteursDemo["courtier-nord"];
  const match = cookieHeader.match(/(?:^|;\s*)jacques_demo_acteur=([^;]+)/);
  return acteurParCode(match?.[1] ? decodeURIComponent(match[1]) : null);
}
