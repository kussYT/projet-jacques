"use client";

import Link,{useLinkStatus} from "next/link";
import {usePathname,useSearchParams} from "next/navigation";
import {useState} from "react";
import Icone,{type Symbole} from "./icones";
import {choisirActeur} from "./demo-acteur/actions";

import {useFragment} from "./fragment";

function Attente() {
  const {pending}=useLinkStatus();
  return pending ? <span className="attente-lien" role="status" aria-label="Chargement"/> : null;
}

export default function Navigation({role,profil,compact=false}:{role:string;profil:string;compact?:boolean}) {
  const [deplie,deplier]=useState(false);
  const path=usePathname();
  const params=useSearchParams();
  const hash=useFragment();
  const [retour,retenir]=useState("");
  const calcul=path.startsWith("/calculatrices");
  const pro=path.startsWith("/courtier") || path==="/cabinet" || ((calcul || path==="/") && ["courtier","responsable","collaborateur"].includes(role));
  const suivi=path.startsWith("/client/suivi/");
  const espace=suivi?path:"/client";
  const dossier=!!params.get("dossier");
  const contexteRetour = pro ? retour.startsWith("/courtier")||retour.startsWith("/cabinet") : retour.startsWith("/client");
  const menu:[Symbole,string,string,boolean][] = pro ? [
    ["accueil","Vue d’ensemble","/courtier",path==="/courtier"&&!dossier&&!hash&&!params.has("vue")],
    ["dossier","Dossiers","/courtier#dossiers",path==="/courtier/exemple"||path==="/courtier"&&(dossier||!!hash)],
    ["clients","Clients","/courtier?vue=clients",path==="/courtier"&&params.get("vue")==="clients"],
    ["calcul","Calculatrices","/calculatrices",calcul],
    ["agenda","Agenda","/cabinet#agenda",path==="/cabinet"&&hash==="#agenda"],
    ["reglages","Paramètres","/cabinet",path==="/cabinet"&&hash!=="#agenda"],
  ] : [
    suivi?["suivi","Mon suivi",espace+"#historique",hash!=="#pieces"]:["accueil","Mon projet","/client",!calcul&&!["#pieces","#envoi"].includes(hash)],
    ["pieces","Mes justificatifs",espace+"#pieces",hash==="#pieces"],
    ...(!suivi?[["envoi","Transmission","/client#envoi",hash==="#envoi"] as [Symbole,string,string,boolean]]:[]),
    ["calcul","Calculatrices","/calculatrices",calcul],
  ];
  const special=path==="/agence"||path==="/demo-acteur";
  return <>
    <header className="top" data-menu={deplie} onBlur={e=>{if(compact&&deplie&&e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget))deplier(false);}} onKeyDown={e=>{
      if(deplie&&e.key==="Escape"){deplier(false);document.getElementById("menu-epure")?.focus();}
    }}>
      <nav aria-label="Navigation principale">
        <Link className="brand" href={pro?"/courtier":"/"}>
          <svg aria-hidden="true" width="32" height="44" viewBox="0 0 32 44">
            <path fill="#008672" d="M1 15l30 8v7L1 23z"/><path fill="#09cca2" d="M1 16Q1 13 4 12L29 1Q31 0 31 3V10L1 23ZM1 34Q1 31 4 30L31 19V28Q31 30 28 31L3 43Q1 44 1 41Z"/>
          </svg>Épure
        </Link>
        {compact&&<button type="button" id="menu-epure" aria-expanded={deplie} aria-controls="liens-epure" onClick={()=>deplier(!deplie)}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 6h18"/><path d="M3 12h18"/><path d="M3 18h18"/></svg>{deplie?"Fermer":"Menu"}</button>}
        <div id="liens-epure" className="nav-links" onClick={e=>{if((e.target as Element).closest("a"))deplier(false);}}>
          <small>{special?"Profils de test":pro?"Espace courtier":"Espace client"}</small>
          {special?<Link href="/demo-acteur">Choisir un profil</Link>:menu.map(([icone,texte,url,actif])=>{
            const contenu=<><Icone nom={icone}/>{texte}</>;
            return url.startsWith(path+"#") && !dossier && !params.has("vue") ? <a key={texte} href={url.slice(path.length)} aria-current={actif?"location":undefined}>{contenu}</a> :
              <Link key={texte} href={url} aria-current={actif?"page":undefined} onClick={()=>{
                if(icone==="calcul"&&!calcul) retenir(path==="/"?"":location.pathname+location.search+location.hash);
              }}>{contenu}<Attente/></Link>;
          })}
          {calcul && contexteRetour && <Link className="retour-projet" href={retour}>← Retour au dossier</Link>}
        </div>
        {pro && <Link href="/demo-acteur" className="profil"><b aria-hidden="true">{profil.slice(0,1)}</b><span>{profil}</span></Link>}
      </nav>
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
    </div></header>
  </>;
}
