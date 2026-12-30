"use client";

import {usePathname} from "next/navigation";
import {useState} from "react";
import dynamic from "next/dynamic";

const Formulaire = dynamic(() => import("./client/formulaire"));

// Le navigateur conserve les champs fichier dans le DOM de cet onglet.
// Quitter le parcours détruit le formulaire, notamment au changement d’acteur.
export default function Atelier() {
  const path = usePathname();
  return path === "/client" || path.startsWith("/calculatrices") ? <Projet path={path}/> : null;
}

function Projet({path}:{path:string}) {
  const visible = path === "/client";
  const [visite, retenir] = useState(visible);
  if (visible && !visite) retenir(true);
  return visite || visible ? <div hidden={!visible}><Formulaire/></div> : null;
}
