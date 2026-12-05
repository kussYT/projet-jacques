import { createHash, timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";

type RefusAcces = "authentification" | "configuration";

export function verifierAccesDemo(autorisation: string | null): RefusAcces | null {
  const identifiant = process.env.DEMO_ACCES_IDENTIFIANT?.trim() ?? "";
  const secret = process.env.DEMO_ACCES_SECRET?.trim() ?? "";
  // Les deux vides = accès ouvert (réactiver : renseigner DEMO_ACCES_*).
  if (!identifiant && !secret) return null;
  if (!identifiant || !/^[!-~]{1,80}$/.test(identifiant) || identifiant.includes(":")
    || !secret || !/^[!-~]{20,128}$/.test(secret)) return "configuration";

  const jeton = autorisation?.match(/^Basic ([A-Za-z0-9+/]{1,284}={0,2})$/i)?.[1];
  if (!jeton) return "authentification";
  const attendu = Buffer.from(`${identifiant}:${secret}`, "ascii").toString("base64");
  const empreinte = (valeur: string) => createHash("sha256").update(valeur).digest();
  return timingSafeEqual(empreinte(jeton), empreinte(attendu)) ? null : "authentification";
}

export function reponseRefusDemo(refus: RefusAcces) {
  const protections = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" };
  return refus === "configuration"
    ? Response.json({ erreur: "Accès à la démo indisponible." }, { status: 503, headers: protections })
    : Response.json({ erreur: "Accès réservé à la démo." }, {
      status: 401, headers: { ...protections, "WWW-Authenticate": 'Basic realm="Projet Jacques", charset="UTF-8"' },
    });
}

export async function exigerAccesDemo() {
  const entetes = await headers();
  if (verifierAccesDemo(entetes.get("authorization")) || entetes.get("sec-fetch-site") === "cross-site") {
    throw new Error("Accès à la démo refusé.");
  }
}
