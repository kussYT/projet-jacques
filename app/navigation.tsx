"use client";

import Link from "next/link";
import {usePathname,useSearchParams} from "next/navigation";
import {useState} from "react";
import Icone,{type Symbole} from "./icones";
import {choisirActeur} from "./demo-acteur/actions";

import {useFragment} from "./fragment";

export default function Navigation({role,profil}:{role:string;profil:string}) {
  const path=usePathname();
  const params=useSearchParams();
  const hash=useFragment();
  const [retour,retenir]=useState("");
  const calcul=path.startsWith("/calculatrices");
  const pro=path==="/courtier" || path==="/cabinet" || ((calcul || path==="/") && ["courtier","responsable","collaborateur"].includes(role));
  const suivi=path.startsWith("/client/suivi/");
  const espace=suivi?path:"/client";
  const dossier=!!params.get("dossier");
  const contexteRetour = pro ? retour.startsWith("/courtier")||retour.startsWith("/cabinet") : retour.startsWith("/client");
  const menu:[Symbole,string,string,boolean][] = pro ? [
    ["tableau","Vue d’ensemble","/courtier",path==="/courtier"&&!dossier&&!hash],
    ["dossier","Dossiers","/courtier#dossiers",path==="/courtier"&&(dossier||!!hash)],
    ["calcul","Calculatrices","/calculatrices",calcul],
    ["agenda","Agenda","/cabinet#agenda",path==="/cabinet"&&hash==="#agenda"],
    ["reglages","Mon cabinet","/cabinet",path==="/cabinet"&&hash!=="#agenda"],
  ] : [
    suivi?["suivi","Mon suivi",espace+"#historique",hash!=="#pieces"]:["accueil","Mon projet","/client",!calcul&&!["#pieces","#envoi"].includes(hash)],
    ["pieces","Mes justificatifs",espace+"#pieces",hash==="#pieces"],
    ...(!suivi?[["envoi","Transmission","/client#envoi",hash==="#envoi"] as [Symbole,string,string,boolean]]:[]),
    ["calcul","Calculatrices","/calculatrices",calcul],
  ];
  const special=path==="/agence"||path==="/demo-acteur";
  return <>
    <header className="top">
      <nav aria-label="Navigation principale">
        <Link className="brand" href={pro?"/courtier":"/"}>
          <svg aria-hidden="true" width="32" height="32" viewBox="0 0 32 32" fill="#40dfb0"><path d="M4 3h26l-6 7H4zm0 10h19l-6 7H4zm0 10h26l-6 7H4z"/></svg>Épure
        </Link>
        <div className="nav-links">
          <small>{special?"Profils de test":pro?"Espace courtier":"Espace client"}</small>
          {special?<Link href="/demo-acteur">Choisir un profil</Link>:menu.map(([icone,texte,url,actif])=>{
            const contenu=<><Icone nom={icone}/>{texte}</>;
            return url.startsWith(path+"#") && !dossier ? <a key={texte} href={url.slice(path.length)} aria-current={actif?"location":undefined}>{contenu}</a> :
              <Link key={texte} href={url} aria-current={actif?"page":undefined} onClick={()=>{
                if(icone==="calcul"&&!calcul) retenir(path==="/"?"":location.pathname+location.search+location.hash);
              }}>{contenu}</Link>;
          })}
          {calcul && contexteRetour && <Link className="retour-projet" href={retour}>← Retour au dossier</Link>}
        </div>
        {pro && <Link href="/demo-acteur" className="profil"><Icone nom="courtier"/><span>{profil}</span></Link>}
      </nav>
    </header>
    <div className="bascule" role="group" aria-label="Changer de vue de démonstration">
      {([["client","Client","client-demo","/client"],["courtier","Courtier","courtier-nord","/courtier"]] as const).map(([icone,nom,code,url])=>{
        const actif=!special && (icone==="courtier"?pro&&role!=="client"&&role!=="agence":!pro&&role==="client");
        return <form key={code} action={choisirActeur} onSubmit={event=>{
          const fichiers=document.querySelectorAll<HTMLInputElement>('.client-grid input[type="file"]');
          if(Array.from(fichiers).some(input=>input.files?.length) &&
            !window.confirm("Changer de profil retirera les fichiers non envoyés. Continuer ?")) event.preventDefault();
        }}>
          <input type="hidden" name="acteur" value={code}/><input type="hidden" name="retour" value={url}/>
          <button type="submit" aria-pressed={actif} disabled={actif}><Icone nom={icone}/>{nom}</button>
        </form>;
      })}
    </div>
  </>;
}
