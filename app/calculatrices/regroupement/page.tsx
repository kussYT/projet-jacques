"use client";
import Icone from "../../icones";
import Link from "next/link";
import {simulation} from "../memoire";
import {useSyncExternalStore} from "react";
import {regrouper} from "@/lib/estimation";
import Echeances from "../echeances";
import styles from "../page.module.css";

const vide = {capital:"",mensualite:"",mois:""};
const format = new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR"});
const eur = (v:number)=>format.format(v/100);
const lire = (v:string)=>/^\d+([.,]\d{1,2})?$/.test(v.trim()) ? Number(v.trim().replace(",",".")) : NaN;
const cents = (v:string)=>Math.round(lire(v)*100);
const subscribe = ()=>()=>{};
const depart = {ans:"",taux:"",assurance:"",frais:""};
const exemple = [{capital:"12000",mensualite:"550",mois:"24"},{capital:"6000",mensualite:"350",mois:"18"}];

const useCredits = simulation([vide,vide]);
const useProjet = simulation(depart);
export default function Regroupement(){
  const actif = useSyncExternalStore(subscribe,()=>true,()=>false);
  const [lignes,set] = useCredits();
  const [projet,changer] = useProjet();
  const credits = lignes.map(c=>({capital:cents(c.capital),mensualite:cents(c.mensualite),mois:lire(c.mois)}));
  const ans=lire(projet.ans), taux=lire(projet.taux), assurance=lire(projet.assurance), frais=cents(projet.frais||"0");
  const erreurs = credits.map((c,i)=>{
    if(Object.values(lignes[i]).some(v=>!v.trim())) return "";
    if(!(c.capital>0 && c.mensualite>0 && Number.isInteger(c.mois) && c.mois>0 && c.mois<=600 &&
      c.capital<=1e10 && c.mensualite<=1e10)) return "Vérifiez les montants positifs et le nombre entier de mois (1 à 600).";
    return c.mensualite*c.mois<c.capital ? "Les échéances restantes ne couvrent pas le capital. Vérifiez le tableau de ce prêt." : "";
  });
  const complet=lignes.every(c=>Object.values(c).every(v=>v.trim())) && projet.ans.trim() && projet.taux.trim() && projet.assurance.trim();
  const valide=Number.isInteger(ans)&&ans>0&&ans<=50&&taux>=0&&taux<=100&&assurance>=0&&assurance<=100&&frais>=0&&frais<=1e10;
  const r=complet && valide && !erreurs.some(Boolean) ? regrouper(credits,ans,taux,assurance,frais) : null;
  return <section className={styles.outils}>
    
    <h1>Regroupement de crédits</h1>
    <div className="onglets-outils"><Link href="/calculatrices">Achat immobilier</Link><span>Regroupement</span></div>
    <a className="button secondary" href="/calculatrices/regroupement" target="_blank" rel="noopener noreferrer">Nouvel onglet ↗</a>
    <p>Comparez les remboursements qui restent à faire à partir d’aujourd’hui. Utilisez des mensualités constantes, assurance comprise, sans différé ni échéance finale majorée.</p>
    <p><button disabled={!actif} onClick={()=>{set(exemple);changer({ans:"5",taux:"5",assurance:"0,30",frais:"700"});}}>Essayer un exemple fictif</button>{" "}
    <button disabled={!actif} onClick={()=>{set([vide,vide]);changer(depart);}}>Réinitialiser</button></p>
    <div className={styles.grille+" regroup"}>
      <div>
        {lignes.map((c,i)=><fieldset key={i} disabled={!actif}>
          <legend><Icone nom="couches"/> Crédit {i+1}</legend>
          {(["capital","mensualite","mois"] as const).map(k=><label key={k}>
            {{capital:"Capital restant dû (€)",mensualite:"Mensualité actuelle (€)",mois:"Mois restants"}[k]}
            <input inputMode={k==="mois"?"numeric":"decimal"} value={c[k]} onChange={e=>set(lignes.map((v,j)=>j===i?{...v,[k]:e.target.value}:v))}/>
          </label>)}
          {erreurs[i] && <p role="alert">{erreurs[i]}</p>}
          {lignes.length>2 && <button onClick={()=>set(lignes.filter((_,j)=>i!==j))}>Retirer le crédit {i+1}</button>}
        </fieldset>)}
        {lignes.length<5 && <button disabled={!actif} onClick={()=>set([...lignes,vide])}>Ajouter un crédit</button>}
        <fieldset disabled={!actif}>
          <legend><Icone nom="accueil"/> Nouveau prêt</legend>
          {(["ans","taux","assurance","frais"] as const).map(k=><label key={k}>
            {{ans:"Durée en années entières",taux:"Taux nominal annuel (%)",assurance:"Assurance annuelle sur capital initial (%)",frais:"Frais et indemnités financés (€)"}[k]}
            <input inputMode="decimal" value={projet[k]} placeholder={k==="frais"?"0":undefined} onChange={e=>changer({...projet,[k]:e.target.value})}/>
          </label>)}
          {complet && !valide && <p role="alert">Vérifiez la durée (1 à 50 ans), les taux (0 à 100 %) et les frais. Deux décimales maximum.</p>}
        </fieldset>
      </div>
      <aside aria-live="polite">
        <h2>Avant et après</h2>
        {!r ? <p>Renseignez de deux à cinq prêts et les conditions du regroupement. Saisissez 0 si le prêt est sans assurance.</p> : <>
          <h3>Mensualité <small>(tous crédits)</small></h3>
          {[r.actuel,r.pret.mensualite].map((val,i)=><div className="barre-credit" key={i}><span>{i?"Après":"Avant"}<small>{i?"Regroupement":lignes.length+" crédits"}</small></span><i><b style={{width:100*val/Math.max(1,r.actuel,r.pret.mensualite)+"%"}}/></i><strong>{eur(val)}</strong></div>)}
          <p>{r.delta===0?"Mensualité inchangée":eur(Math.abs(r.delta))+(r.delta<0?" de moins":" de plus")+" le premier mois"}</p>
          <table><thead><tr><th>Indicateur</th><th>Avant</th><th>Après</th></tr></thead>
          <tbody>{[["Capital",eur(r.capital),eur(r.pret.initial)],["Premier mois",eur(r.actuel),eur(r.pret.mensualite)],["Durée",r.duree+" mois",r.pret.lignes.length+" mois"],["Total restant",eur(r.reste),eur(r.total)]].map(l=>
            <tr key={l[0]}><th>{l[0]}</th><td>{l[1]}</td><td>{l[2]}</td></tr>)}</tbody></table>
          <p className="ecart-credit" data-hausse={r.variation>0} data-testid="difference"><Icone nom={r.variation>0?"alerte":"ok"}/> {r.variation===0?"Total inchangé":r.variation>0?"Surcoût estimé":"Économie totale estimée"}<strong>{eur(Math.abs(r.variation))}</strong></p>
          {r.delta<0 && r.variation>0 && <p>La mensualité baisse, mais le total à rembourser augmente.</p>}
          <a className="button voir-plan" href="#plan-credit">Voir l’échéancier</a><p>Les anciens crédits prennent fin à des dates différentes si leurs durées divergent. La variation du premier mois ne se prolonge donc pas nécessairement.</p>
          <p>Frais financés {eur(frais)} · intérêts {eur(r.pret.interets)} · assurance {eur(r.pret.primes)}</p>
        </>}
        <details><summary>Hypothèses de calcul</summary><p>Simulation indicative à taux fixe, sans trésorerie supplémentaire. Les frais non renseignés sont supposés nuls. Aucun dossier modifié.</p></details>
      </aside>
    </div>
    {r && <div id="plan-credit"><Echeances key={r.pret.initial} capital={r.pret.initial/100} ans={ans} taux={taux} assurance={assurance}/></div>}
  </section>;
}
