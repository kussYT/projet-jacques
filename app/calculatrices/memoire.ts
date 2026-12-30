"use client";

import {useSyncExternalStore} from "react";

// Mémoire de navigation uniquement, sans écriture sur disque ni données serveur.
export function simulation<T>(initial:T) {
  let valeur = initial;
  const abonnements = new Set<()=>void>();
  function ecouter(fn:()=>void) {
    abonnements.add(fn);
    return () => { abonnements.delete(fn); };
  }
  function modifier(prochaine:T) {
    valeur = prochaine;
    abonnements.forEach(fn=>fn());
  }
  return function useSimulation() {
    return [useSyncExternalStore(ecouter,()=>valeur,()=>initial),modifier] as const;
  };
}
