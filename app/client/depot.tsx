"use client";

import { useEffect, useRef, useState } from "react";
import {
  ACCEPT_DEPOT_CLIENT,
  LIBELLE_FORMATS_DEPOT,
  fichierAccepteClient,
  messageFormatDepotRefuse,
} from "@/lib/formats-depot-client";

export default function Depot({
  categorie,
  libelle,
  doublon=false,
  onChangeFilled,
}: {
  categorie: string;
  libelle: string;
  doublon?: boolean;
  onChangeFilled?: (cle: string, rempli: boolean, fichier?: File) => void;
}) {
  const fichier = useRef<HTMLInputElement>(null);
  const [nom, setNom] = useState("");
  const [erreurLocale, setErreurLocale] = useState("");

  useEffect(()=>()=>{onChangeFilled?.(categorie,false);},[categorie,onChangeFilled]);
  const vider = () => {
    if (fichier.current) {
      fichier.current.value = "";
      fichier.current.focus();
    }
    setNom("");
    setErreurLocale("");
    onChangeFilled?.(categorie, false);
  };

  return (
    <div className="depot" data-filled={!!nom}>
      <input
        ref={fichier}
        className="sr-only"
        id={`piece-${categorie}`}
        name={categorie}
        type="file"
        accept={ACCEPT_DEPOT_CLIENT}
        onChange={(event) => {
          const choisi = event.target.files?.[0];
          if (!choisi) {
            setNom("");
            setErreurLocale("");
            onChangeFilled?.(categorie, false);
            return;
          }
          if (!fichierAccepteClient(choisi)) {
            event.target.value = "";
            setNom("");
            setErreurLocale(messageFormatDepotRefuse);
            onChangeFilled?.(categorie, false);
            return;
          }
          setErreurLocale("");
          setNom(choisi.name);
          onChangeFilled?.(categorie, true, choisi);
        }}
      />
      <label htmlFor={`piece-${categorie}`} className="depot-zone">
        <span className="depot-icon" aria-hidden="true">{nom ? "✓" : "↑"}</span>
        <span className="depot-text">
          <strong>{libelle}</strong>
          <small aria-live="polite" title={nom}>
            {nom || `Ajouter un fichier (${LIBELLE_FORMATS_DEPOT})`}
          </small>
        </span>
      </label>
      {doublon && <small role="alert">Fichier déjà choisi dans un autre emplacement. À remplacer ou retirer.</small>}
      {nom && (
        <button
          className="remove-file"
          type="button"
          aria-label={`Retirer le fichier : ${libelle}`}
          onClick={vider}
        >
          ×
        </button>
      )}
      {erreurLocale && <p className="depot-erreur" role="alert">{erreurLocale}</p>}
    </div>
  );
}
