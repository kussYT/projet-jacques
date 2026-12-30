"use client";
import {useState} from "react";
import {echeancier} from "@/lib/estimation";
import styles from "./page.module.css";

type Offre = ReturnType<typeof echeancier>;
const format = new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR"});
const euros = (c:number)=>format.format(c/100);
function exporter(offre:Offre) {
  const csv = ["Mois;Capital remboursé;Intérêts;Assurance;Mensualité;Solde",
    ...offre.lignes.map(l=>[l.mois,...[l.amorti,l.interet,l.prime,l.paiement,l.solde]
      .map(c=>(c/100).toFixed(2).replace(".",","))].join(";"))].join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));
  const a = document.createElement("a");
  a.href=url;
  a.download="echeancier-"+offre.ans+"-ans.csv";
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export default function Echeances({capital,ans,taux,assurance}:{capital:number;ans:number;taux:number;assurance:number}) {
  const [a, garder] = useState<Offre|null>(null);
  const [annee, voir] = useState(1);
  const b = echeancier(capital,ans,taux,assurance);
  const active = Math.min(annee,Math.ceil(b.lignes.length/12));
  const ecart = a ? b.cout-a.cout : 0;
  return <section className={styles.detail}>
    <h2>Comparer deux offres</h2>
    <p>Capital identique de {euros(b.initial)}. Coût limité aux intérêts et à l’assurance. Les frais propres à chaque banque sont exclus.</p>
    {!a ? <button onClick={()=>garder(b)}>Garder cette offre comme référence</button> : <>
      <p>Modifiez la durée, le taux ou l’assurance dans le formulaire pour ajuster l’offre B.</p>
      <div className={styles.scroll}>
      <table><thead><tr><th>Offre</th><th>Durée</th><th>Taux</th><th>Assurance</th><th>Première mensualité</th><th>Coût</th></tr></thead>
        <tbody>{[a,b].map((o,i)=><tr key={i}><th>{i?"B":"A"}</th><td>{o.ans} ans</td><td>{o.taux.toLocaleString("fr-FR",{maximumFractionDigits:4})} %</td><td>{o.assurance.toLocaleString("fr-FR",{maximumFractionDigits:4})} %</td><td>{euros(o.mensualite)}</td><td>{euros(o.cout)}</td></tr>)}</tbody>
      </table></div>
      <p role="status">{ecart===0 ? "Coût identique." : "L’offre B coûte "+euros(Math.abs(ecart))+(ecart>0?" de plus":" de moins")+" que l’offre A."}</p>
      <button onClick={()=>garder(null)}>Effacer la référence</button>
    </>}
    <small> La référence est effacée si le capital change ou si la simulation devient incomplète.</small>
    <h2>Tableau d’amortissement {a?"de l’offre B":""}</h2>
    <p>Intérêts {euros(b.interets)} · Assurance {euros(b.primes)} · Total versé {euros(b.initial+b.cout)}</p>
    <label>Année du prêt <select value={active} onChange={e=>voir(Number(e.target.value))}>
      {Array.from({length:Math.ceil(b.lignes.length/12)},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}
    </select></label>
    <div className={styles.scroll} tabIndex={0} role="region" aria-label="Échéances mensuelles">
      <table><thead><tr><th>Mois</th><th>Mensualité</th><th>Capital remboursé</th><th>Intérêts</th><th>Assurance</th><th>Capital restant</th></tr></thead>
      <tbody>{b.lignes.slice((active-1)*12,active*12).map(l=><tr key={l.mois}><th>{l.mois}</th><td>{euros(l.paiement)}</td><td>{euros(l.amorti)}</td><td>{euros(l.interet)}</td><td>{euros(l.prime)}</td><td>{euros(l.solde)}</td></tr>)}</tbody></table>
    </div>
    <p>Arrondis mensuels au centime. La dernière échéance est ajustée pour solder le prêt.</p>
    <button onClick={()=>exporter(b)}>Télécharger les {b.lignes.length} échéances (CSV)</button>
  </section>;
}
