"use server";

import { exigerAccesDemo } from "@/lib/acces-demo";
import { exigerDroitDossier } from "@/lib/acces-pieces";
import { lireConfigOllama } from "@/lib/ollama-config";

export async function orienter(dossier: string, question: string) {
  await exigerAccesDemo();
  if (!await exigerDroitDossier(dossier, "lire_piece")) throw new Error("Accès refusé");
  if (typeof question !== "string" || question.length > 300) return "aide";
  const config = lireConfigOllama();
  if (config.active) {
    try {
      const rep = await fetch(config.url + "/api/chat", {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(6000),
        headers: {"Content-Type":"application/json"},
        body: JSON.stringify({ model:config.modele, stream:false, options:{temperature:0},
          format:{type:"string",enum:["pieces","comptes","controles","aide"]},
          messages:[{role:"system",content:"Classe la question en pieces (manquantes), comptes (opérations bancaires), controles (écarts, primes) ou aide (autre)."},
            {role:"user",content:question}] }),
      });
      if (rep.ok) {
        const choix = JSON.parse((await rep.json()).message.content);
        if (["pieces","comptes","controles","aide"].includes(choix)) return String(choix);
      }
    } catch { /* La recherche par mots clés reste disponible hors ligne. */ }
  }
  if (/manqu|pièce|justificatif|document/i.test(question)) return "pieces";
  if (/compte|prêt|crédit|débit|échéance|virement/i.test(question)) return "comptes";
  if (/vérifi|écart|prime|contrôle|anomal/i.test(question)) return "controles";
  return "aide";
}
