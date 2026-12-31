"use client";
import Icone from "../icones";

import {useState} from "react";
import Link from "next/link";
import {ouvrirDossier} from "./actions";

type Ligne = {id:string; nom:string; statut:string; date:string; prix:number};
const groupes = ["Tous les dossiers","À examiner","En attente de pièces","Pré-études validées"];
const etape = (d:Ligne) => d.statut==="Pré-étude validée" ? 3 : d.statut==="Complément demandé" ? 2 : 1;
const euros = new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR",maximumFractionDigits:0});
const cle = (s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();

export default function Tableau({dossiers,clients=false}:{dossiers:Ligne[];clients?:boolean}) {
  const [filtre,choisir] = useState(0);
  const [recherche,saisir] = useState("");
  const [anciens,trier] = useState(false);
  const liste = dossiers.filter(d=>(!filtre || etape(d)===filtre) && cle(d.nom).includes(cle(recherche.trim())));
  if (anciens) liste.reverse();
  const total = dossiers.length;
  return <div className="tableau">
    <div className="indicateurs">
      {groupes.map((titre,i)=>{
        const n = i ? dossiers.filter(d=>etape(d)===i).length : total;
        return <button key={titre} type="button" aria-pressed={i===filtre} onClick={()=>choisir(i)}>
          <span><Icone nom={i===0?"dossier":i===1?"loupe":i===2?"suivi":"ok"}/>{titre}</span><strong>{n}</strong>
          <i><b style={{width: total ? 100*n/total+"%" : "0%"}}/></i>
        </button>;
      })}
    </div>
    {!clients && <Link className="specimen-lien" href="/courtier/exemple"><Icone nom="pieces"/> Essayer le contrôle des revenus · Thomas Martin →</Link>}
    <section id="dossiers">
      <div className="barre">
        <h2><Icone nom="dossier"/> {clients?"Clients par dossier":"Dossiers reçus"} <span className="compte">{liste.length}</span></h2>
        <input type="search" aria-label="Rechercher un dossier" placeholder="Rechercher un nom…" value={recherche} onChange={e=>saisir(e.target.value)}/>
        <select aria-label="Ordre de réception" value={anciens?"asc":"desc"} onChange={e=>trier(e.target.value==="asc")}>
          <option value="desc">Plus récents</option><option value="asc">Plus anciens</option>
        </select>
      </div>
      {!total ? <p>Aucun dossier reçu. <Link href="/demo-acteur">Choisir un profil de démonstration</Link></p> : !liste.length ?
        <p role="status">Aucun résultat. <button className="secondary" onClick={()=>{saisir("");choisir(0);}}>Effacer les filtres</button></p> :
        <ul className="portefeuille">
          {liste.map(d=><li key={d.id}>
            <form action={ouvrirDossier.bind(null,d.id)}>
              <button aria-label={"Ouvrir le dossier de "+d.nom}>
                <span className="personne"><b aria-hidden="true">{d.nom.trim().slice(0,1)}</b>{d.nom}</span>
                <span><small>Reçu le</small>{d.date}</span>
                <span><small>Prix du bien</small>{euros.format(d.prix)}</span>
                <span className="pastille" data-etape={etape(d)}>{d.statut}</span>
                <span className="ouvrir">{["","Examiner","Suivre","Consulter"][etape(d)]} →</span>
              </button>
            </form>
          </li>)}
        </ul>}
    </section>
  </div>;
}
