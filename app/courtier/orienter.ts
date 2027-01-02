"use server";

import { classerQuestion, rubriques } from "@/lib/questions-dossier";
import { lireActeurDemo } from "@/lib/acteur-demo";
import { exigerAccesDemo } from "@/lib/acces-demo";
import { exigerDroitDossier } from "@/lib/acces-pieces";
import { lireConfigOllama } from "@/lib/ollama-config";

export async function orienter(dossier: string, question: string, profil:string, contexte=false) {
  await exigerAccesDemo();
  if((await lireActeurDemo()).code!==profil)return {choix:"profil",ia:false};
  if (!await exigerDroitDossier(dossier, "lire_piece")) throw new Error("Accès refusé");
  if (typeof question !== "string" || question.length > 300 || !question.trim()) return {choix:"aide", ia:false};
  const local = classerQuestion(question);
  if (contexte || local === "decision") return {choix:local, ia:false};
  const config = lireConfigOllama();
  if (config.active && /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\/?$/.test(config.url)) {
    try {
      const rep = await fetch(config.url + "/api/chat", {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(6000),
        headers: {"Content-Type":"application/json"},
        body: JSON.stringify({ model:config.modele, stream:false, options:{temperature:0},
          format:{type:"string",enum:[...Object.keys(rubriques),"aide"]},
          messages:[{role:"system",content:"Classe la question en pieces (manquantes), revenus (salaires), credits (prêts ou échéances), comptes (autres opérations bancaires), controles (écarts, primes) ou aide (autre)."},
            {role:"user",content:question}] }),
      });
      if (rep.ok) {
        const choix = JSON.parse((await rep.json()).message.content);
        if (typeof choix === "string" && Object.hasOwn(rubriques,choix)
          && (local === "aide" || choix === local)) return {choix, ia:true};
      }
    } catch { /* La recherche par mots clés reste disponible hors ligne. */ }
  }
  return {choix:local, ia:false};
}
