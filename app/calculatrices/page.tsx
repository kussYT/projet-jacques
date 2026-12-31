"use client";
import Link from "next/link";
import Echeances from "./echeances";
import {simulation} from "./memoire";
import {useSyncExternalStore} from "react";
import { estimation, euros } from "@/lib/estimation";
import styles from "./page.module.css";

const champs = {
  revenu: "Revenus mensuels du foyer (€)",
  charges: "Crédits en cours par mois (€)",
  prix: "Prix du bien (€)",
  apport: "Apport (€)",
  frais: "Frais d’acquisition (€)",
  garantie: "Garantie et autres frais (€)",
  duree: "Durée (années)",
  taux: "Taux nominal annuel (%)",
  assurance: "Assurance annuelle sur capital initial (%)",
};
const depart = { revenu:"", charges:"", prix:"", apport:"", frais:"", garantie:"", duree:"20", taux:"", assurance:"0,30" };
type Cle = keyof typeof depart;
const monnaie = new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR"});
const subscribe = () => () => {};
const useProjet = simulation(depart);
export default function Calculatrices() {
  const [s, set] = useProjet();
  const pret = useSyncExternalStore(subscribe, () => true, () => false);
  const nombre = (k: Cle) => Number(s[k].trim().replace(",","."));
  const invalide = (k: Cle) => {
    const n = nombre(k);
    if (!s[k].trim()) return k === "duree" || k === "assurance";
    return !/^\d+([.,]\d{1,4})?$/.test(s[k].trim()) ||
      (k === "duree" ? !Number.isInteger(n) || n < 1 || n > 50 :
        k === "assurance" || k === "taux" ? n > 100 : n > 1e9);
  };
  const incorrect = (Object.keys(s) as Cle[]).some(invalide);
  const revenu = nombre("revenu"), charges = nombre("charges"), prix = nombre("prix");
  const frais = nombre("frais") + nombre("garantie"), apport = nombre("apport");
  const capital = Math.max(0,prix + frais - apport);
  const simuler = (ans:number) => {
    const r = estimation(capital,0,ans,nombre("taux"),revenu,charges,nombre("assurance"));
    const cout = Math.max(0,r.mensualite * ans * 12 - capital);
    return {...r,cout};
  };
  const duree = nombre("duree");
  const r = simuler(duree);
  const taux = !!s.taux.trim();
  return <section className={styles.outils}>
    <h1>Calculatrices immobilières</h1>
    <a className="button secondary" href="/calculatrices" target="_blank" rel="noopener noreferrer">Nouvel onglet ↗</a>
    <div className="onglets-outils"><span>Achat immobilier</span><Link href="/calculatrices/regroupement">Regrouper mes crédits</Link></div>
    <p>Simulation indépendante du dossier.</p>
    <div className={styles.grille}>
      <div>
        {(["Foyer","Acquisition","Financement"]).map((titre,i) => <fieldset key={titre} disabled={!pret}>
          <legend>{titre}</legend>
          {(Object.keys(s) as Cle[]).slice([0,2,6][i],[2,6,9][i]).map(k =>
            <label key={k}>{champs[k]}
              <input inputMode="decimal" value={s[k]} aria-invalid={invalide(k)}
                placeholder={k === "taux" ? "Facultatif" : "0"}
                onChange={e=>set({...s,[k]:e.target.value})}/>
              {invalide(k) && <small>{k === "duree" ? "Entrez 1 à 50 années entières." : "Vérifiez la valeur positive ou nulle et son format."}</small>}
            </label>)}
          {i === 1 && <a href="https://www.immobilier.notaires.fr/fr/frais-de-notaire" target="_blank" rel="noreferrer">Estimer les frais chez les Notaires de France ↗</a>}
        </fieldset>)}
        <button type="button" onClick={()=>set(depart)}>Réinitialiser</button>
      </div>
      <aside aria-live="polite">
        {incorrect ? <p>Corrigez les champs signalés pour reprendre le calcul.</p> : <>
          <h2>Capacité d’emprunt</h2>
          <div aria-hidden="true" className={styles.cadran} style={{background:`conic-gradient(#08765f ${revenu ? Math.min(100,charges/revenu*100) : 0}%, #e1e9f2 0)`}}>
            <span>{revenu ? Math.round(charges/revenu*100)+" %" : "—"}</span>
          </div>
          {revenu > 0 ? <>
            Mensualité disponible <strong>{monnaie.format(Math.max(0,revenu*0.35-charges))}</strong>
            <p>Endettement actuel · {((charges/revenu)*100).toFixed(1).replace(".",",")} %</p>
            {taux && <><p>Capital indicatif sur {duree} ans</p><strong>{euros.format(r.capacite)}</strong>
              <p>Budget d’achat après frais et apport · {euros.format(Math.max(0,r.capacite+apport-frais))}</p></>}
          </> : <p>Revenus à renseigner</p>}
          {!taux && <p>Ajoutez un taux pour comparer les durées.</p>}
          <h2>Votre achat</h2>
          {prix > 0 ? <>
            Montant à financer <strong>{monnaie.format(capital)}</strong>
            {taux && capital > 0 && <>
              Mensualité avec assurance <strong>{monnaie.format(r.mensualite)}</strong>
              {revenu > 0 && <p>Endettement après achat · {r.endettement.toFixed(1).replace(".",",")} %<br/>Reste après crédits · {monnaie.format(r.reste)}/mois</p>}
              <h2>Comparer les durées</h2>
              <table><thead><tr><th>Durée</th><th>Par mois</th><th>Intérêts + assurance</th></tr></thead>
                <tbody>{[...new Set([15,20,25,duree])].sort((a,b)=>a-b).map(ans=>{
                  const ligne = simuler(ans);
                  return <tr key={ans} aria-current={ans===duree}><td>{ans} ans</td><td>{euros.format(ligne.mensualite)}</td><td>{euros.format(ligne.cout)}</td></tr>;
                })}</tbody></table>
            </>}
          </> : <p>Prix à renseigner</p>}
        </>}
        <details><summary>Hypothèses de calcul</summary><p>Simulation indicative, sans accord bancaire. Hypothèse d’effort de 35 %, prêt à taux fixe et assurance constante modifiable. Les frais non renseignés comptent pour zéro. Les comparaisons de durée conservent le même taux et excluent les frais du coût affiché.</p></details>
      </aside>
    </div>
    {!incorrect && taux && prix>0 && capital>=0.01 && <Echeances key={Math.round(capital*100)} capital={capital} ans={duree} taux={nombre("taux")} assurance={nombre("assurance")}/>}
  </section>;
}
