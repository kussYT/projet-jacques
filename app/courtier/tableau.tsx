"use client";
import Icone from "../icones";

import {inviter} from "../client/actions";
import {useState} from "react";
import Link from "next/link";
import {ouvrirDossier} from "./actions";

type Ligne = {id:string; nom:string; statut:string; date:string; mois:string; bien:string; apport:number; prix:number};

const etape = (d:Ligne) => d.statut==="Pré-étude validée" ? 3 : d.statut==="Complément demandé" ? 2 : 1;
const euros = new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR",maximumFractionDigits:0});
const cle = (s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();

export default function Tableau({dossiers,clients=false,moisActuel,nomProfil,validite="24 h"}:{validite?:string;nomProfil:string;moisActuel:string;dossiers:Ligne[];clients?:boolean}) {
  const [lien,afficherLien]=useState("");
  const [creation,enCours]=useState(false);
  const [periode,duree]=useState(6);
  const [filtre,choisir] = useState(0);
  const [recherche,saisir] = useState("");
  const [anciens,trier] = useState(false);
  const liste = dossiers.filter(d=>(!filtre || (filtre===4 ? etape(d)!==3 : etape(d)===filtre)) && cle(d.nom).includes(cle(recherche.trim())));
  if (anciens) liste.reverse();
  const total = dossiers.length;
  const compte=(i:number)=>dossiers.filter(d=>!i||etape(d)===i).length;
  const [an,m]=moisActuel.split("-").map(Number);
  const serie=Array.from({length:periode},(_,i)=>{
    const date=new Date(Date.UTC(an,m-periode+i,1));
    return {lib:date.toLocaleDateString("fr-FR",{month:"short",timeZone:"UTC"}),n:dossiers.filter(d=>d.mois===date.toISOString().slice(0,7)).length};
  });
  const haut=Math.max(4,...serie.map(p=>p.n));
  const points=serie.map((p,i)=>[44+596*i/(periode-1),191-p.n*156/haut]);
  function filtrer(i:number){choisir(i);saisir("");document.getElementById("dossiers")?.scrollIntoView();}
  return <div className="bureau">
    <div className="tete"><h1>{clients?"Clients":"Bonjour "+nomProfil}</h1>
      <button aria-label="Rechercher" onClick={()=>document.getElementById("recherche")?.focus()}><Icone nom="loupe"/></button>
      {!clients&&<a href="#priorites" aria-label="Priorités"><Icone nom="cloche"/></a>}
      <button disabled={creation} onClick={async()=>{
        enCours(true);
        try {
          const url=await inviter();
          afficherLien(url ? location.origin+url : "Profil courtier ou responsable requis.");
        } catch {afficherLien("Invitation indisponible. Réessaye.");}
        finally {enCours(false);}
      }}>+ Nouveau dossier</button>
    </div>
    {lien && <section aria-live="polite"><h2>Inviter un client</h2>
      {lien.startsWith("http")?<><p>Ouvrir dans une session client séparée. Lien à usage unique, valable {validite}. Aucun envoi automatique.</p>
      <label>Lien d’invitation<input readOnly value={lien} onFocus={e=>e.target.select()}/></label></>:<p>{lien}</p>}
      <button className="secondary" onClick={()=>afficherLien("")}>Fermer</button></section>}
    {!clients&&<>
    <div className="chiffres">{(["Dossiers actifs","À vérifier","Pré-études validées"]).map((label,i)=>
      <button key={label} onClick={()=>filtrer([4,1,3][i])}><i><Icone nom={i===0?"dossier":i===1?"loupe":"ok"}/></i><span>{label}<b>{i===0?total-compte(3):compte(i===1?1:3)}</b></span></button>)}</div>
    <div className="activite">
      <section><div className="tete"><h2>Dossiers reçus</h2><select aria-label="Période" value={periode} onChange={e=>duree(Number(e.target.value))}>{[3,6,12].map(n=><option key={n} value={n}>{n} derniers mois</option>)}</select></div>
        <svg viewBox="0 0 682 228" role="img" aria-label={serie.map(p=>p.lib+" "+p.n).join(", ")}>
          <defs><linearGradient id="vert" x2="0" y2="1"><stop stopColor="#92e7c7"/><stop offset="1" stopColor="#ecfaf6"/></linearGradient></defs>
          {[0,1,2,3,4].map(i=><path key={i} d={"M32 "+(191-i*39)+"H667"} stroke="#dbe2eb"/>)}
          <path d={"M44 191L"+points.join("L")+"L640 191Z"} fill="url(#vert)" opacity=".72"/>
          <polyline points={points.join(" ")} fill="none" stroke="#009969" strokeWidth="3"/>
          {points.map(([x,y],i)=><g key={i} textAnchor="middle" fontSize="16"><circle cx={x} cy={y} r="4" stroke="#008360" fill="white" strokeWidth="3"/><text x={x} y={y-13} fontWeight="700">{serie[i].n}</text><text x={x} y="216">{serie[i].lib}</text></g>)}
        </svg>
      </section>
      <section id="priorites"><h2>Priorités du jour</h2>
        {[["Compléments demandés","Suivre les pièces attendues"],["Dossiers à vérifier","Examiner les justificatifs"],["Pré-études validées","Consulter les dossiers traités"]].map(([label,aide],i)=>
          <button key={label} onClick={()=>filtrer([2,1,3][i])}><i><Icone nom={i===0?"pieces":i===1?"loupe":"ok"}/></i><span>{label}<small>{aide}</small></span><b>{compte([2,1,3][i])}</b>›</button>)}
      </section>
    </div></>}
    <section id="dossiers">
      <div className="tete"><h2>{clients?"Clients par dossier":"Dossiers à traiter"}</h2>
        {["Tous","À vérifier","Compléments","Validés"].map((nom,i)=><button key={nom} aria-pressed={filtre===i} onClick={()=>choisir(i)}>{nom} ({compte(i)})</button>)}
        <select aria-label="Ordre de réception" value={anciens?"asc":"desc"} onChange={e=>trier(e.target.value==="asc")}><option value="desc">Plus récents</option><option value="asc">Plus anciens</option></select>
      </div>
      <input id="recherche" type="search" aria-label="Rechercher un dossier" placeholder="Rechercher un nom…" value={recherche} onChange={e=>saisir(e.target.value)}/>
      {filtre===4&&<p>Dossiers actifs · <button className="secondary" onClick={()=>choisir(0)}>Tout afficher</button></p>}
      <div className="colonnes"><span>Client</span><span>Projet</span><span>Prix du bien</span><span>Statut</span><span>Reçu le</span><span>Action</span></div>
      {!total ? <p>Aucun dossier reçu. <Link href="/demo-acteur">Choisir un profil de démonstration</Link></p> : !liste.length ?
        <p role="status">Aucun résultat. <button className="secondary" onClick={()=>{saisir("");choisir(0);}}>Effacer les filtres</button></p> :
        <ul className="lignes-epure">
          {liste.map(d=><li key={d.id}>
            <form action={ouvrirDossier.bind(null,d.id)}>
              <button aria-label={"Ouvrir le dossier de "+d.nom}>
                <span className="personne"><b aria-hidden="true">{d.nom.trim().split(/\s+/).slice(0,2).map(m=>m[0]).join("").toUpperCase()}</b>{d.nom}</span>
                <span><Icone nom="accueil"/> {d.bien}</span>
                <span>{euros.format(d.prix)}</span>
                <span className="pastille" data-etape={etape(d)}>{d.statut}</span>
                <span>{d.date}</span><span className="ouvrir">{["","Examiner","Suivre","Consulter"][etape(d)]} →</span>
              </button>
            </form>
          </li>)}
        </ul>}
    </section>
    {!clients&&<Link className="specimen-lien" href="/courtier/exemple"><Icone nom="pieces"/> Essayer le contrôle des revenus · Thomas Martin →</Link>}
  </div>;
}
