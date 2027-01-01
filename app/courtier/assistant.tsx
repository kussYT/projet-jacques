"use client";
import Link from "next/link";
import {useEffect,useRef,useState} from "react";
import Icone from "../icones";
import {rubriques,type Rubrique} from "@/lib/questions-dossier";
import {prioriteDialogue} from "@/lib/questions-dossier";
import {orienter} from "./orienter";

type Entree={texte:string;lien?:string;personne?:number;code?:string;mois?:string;inclus?:boolean};
type Index=Record<Rubrique,Entree[]>;
type Sujet={type:Rubrique;personne?:number;code?:string;mois?:string};
type Tour={question:string;titre:string;lignes:Entree[];sujet?:Sujet;ia?:boolean};
const normaliser=(s:string)=>s.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu,"").replace(/[^a-z0-9]+/g," ").trim();
const mois="janvier fevrier mars avril mai juin juillet aout septembre octobre novembre decembre".split(" ");

function repondre(question:string,choix:string,avant:Sujet|undefined,index:Index,noms:string[],codes:string[]):Tour{
  const court=(titre:string,sujet?:Sujet)=>({question,titre,lignes:[],sujet});
  if(choix==="decision")return court("La décision de financement ne relève pas de cet assistant.");
  const q=normaliser(question), mots=q.split(" ");
  const preuve=/source|preuve|justifi[eé]|d ou|vient|provient|origine|montre|quelle page/.test(q);
  const personnes=noms.flatMap((n,i)=>normaliser(n).split(" ").some(t=>t.length>2&&mots.includes(t))?[i]:[]);
  const prets=codes.filter(c=>normaliser(c).split(" ").some(t=>t.length>2&&mots.includes(t)));
  const foyer=/foyer|ensemble|couple/.test(q);
  const role=/co ?emprunteur/.test(q)?1:/\bemprunteur\b/.test(q)?0:undefined;
  const moisIndex=mois.findIndex(m=>mots.includes(m));
  const annee=q.match(/\b20\d\d\b/)?.[0];
  const periode=moisIndex>=0?(annee??"")+"-"+String(moisIndex+1).padStart(2,"0"):question.match(/20\d\d-\d\d/)?.[0];
  const suite=preuve||/^(et |pour |celle |celui |cette |ce |ses )/.test(q)||choix==="aide";
  if(prets.length>1||(!foyer&&role==null&&personnes.length>1))return court("Précisez une personne ou un crédit.",avant);
  const personne=role??personnes[0]??(!foyer&&suite?avant?.personne:undefined);
  const code=prets[0]??(suite?avant?.code:undefined);
  let type=Object.hasOwn(rubriques,choix)?choix as Rubrique:undefined;
  if(prets.length && (!type||type==="mensualite"||preuve&&type!=="pieces"))type="credits";
  if(!type&&(preuve||foyer||personnes.length||role!=null||periode))type=avant?.type;
  if(!type&&(foyer||personnes.length||role!=null))type="bases";
  if(periode&&(!type||type==="bases"))type="revenus";
  if(avant?.type==="credits"&&preuve&&(!type||type==="mensualite"||type==="credits"))type="credits";
  if(type==="mensualite" && (code||avant?.type==="credits"&&suite)) type="credits";
  if(type==="mensualite" && /cette|d ou/.test(q)&&!avant&&!code)return court("De quelle mensualité parlez-vous ? Précisez le prêt ou la capacité disponible.");
  if(!type)return court("Précisez le revenu, la pièce ou le crédit à rechercher.",avant);
  if((role!=null||personnes.length)&&!["bases","revenus","anciennete"].includes(type))
    return court("Ce résultat n’est pas ventilé par personne. Précisez le revenu ou le prêt à vérifier.");
  if(/\bbrut\b/.test(q))return court("Salaire brut non indexé. Consultez le bulletin original.");
  if(type==="credits"&&!code&&codes.length>1&&(preuve||/cette mensualite|ce pret/.test(q)))
    return court("Quelle mensualité ? Précisez "+codes.join(" ou ")+".",{type});
  if(type==="bases"&&preuve)type="revenus";
  const moisFiltre=periode??(preuve?avant?.mois:undefined);
  const sujet:Sujet={type,personne:type==="bases"||type==="revenus"||type==="anciennete"?personne:undefined,code:type==="credits"||type==="pieces"?code:undefined,mois:type==="revenus"?moisFiltre:undefined};
  let lignes=index[type];
  if(type==="bases"||type==="revenus"){
    if(personne!=null)lignes=lignes.filter(e=>e.personne===personne);
    if(moisFiltre)lignes=lignes.filter(e=>e.mois?.endsWith(moisFiltre));
  }
  if(type==="anciennete"&&personne!=null)lignes=lignes.filter((_,i)=>i===personne);
  if(type==="credits"&&code){
    lignes=lignes.filter(e=>e.code===code);
    if(preuve&&!lignes.some(e=>e.lien))lignes=[...lignes,{texte:"Aucune page justificative reliée à ce crédit. Vérifiez le dossier."}];
  }
  if(type==="mensualite")lignes=[...lignes.slice(0,2),...index.bases.slice(0,1)];
  if(type==="comptes")lignes=[...lignes,...index.commissions];
  if(type==="pieces"&&code)lignes=lignes.filter(e=>e.texte.includes(code));
  if(preuve&&type==="revenus"&&!periode&&(avant?.type==="bases"||choix==="bases")){
    const retenues=lignes.filter(e=>e.inclus);
    if(!retenues.length)return {question,titre:"Aucun bulletin retenu comme preuve de cette base. Vérifiez la saisie.",sujet,lignes:index.bases.filter(e=>personne==null||e.personne===personne)};
    lignes=retenues;
  }
  return {question,titre:rubriques[type],sujet,lignes:lignes.length?lignes:[{texte:"Aucune donnée correspondante indexée. Un contrôle manuel reste nécessaire."}]};
}

export default function Assistant({profil,dossier,index,noms,codes,kitPublic=false}:{kitPublic?:boolean;profil:string;dossier:string;index:Index;noms:string[];codes:string[]}){
  const [fil,modifier]=useState<Tour[]>([]);
  const [attente,bloquer]=useState(false);
  const [ouvert,ouvrir]=useState(false);
  useEffect(()=>{
    const large=window.matchMedia("(min-width:1200px)");
    function fermerSurBureau(){if(large.matches)ouvrir(false);}
    large.addEventListener("change",fermerSurBureau);
    return ()=>large.removeEventListener("change",fermerSurBureau);
  },[]);
  const liste=useRef<HTMLDivElement>(null), champ=useRef<HTMLInputElement>(null), bouton=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if(ouvert)champ.current?.focus();
    const dernier=liste.current?.lastElementChild;
    if(dernier&&liste.current)liste.current.scrollTop=dernier.getBoundingClientRect().top-liste.current.getBoundingClientRect().top+liste.current.scrollTop;
  },[fil,ouvert]);
  function fermer(){ouvrir(false);bouton.current?.focus();}
  return <>
    <button className="ouvrir-chat" ref={bouton} aria-expanded={ouvert} aria-controls="assistant" onClick={()=>ouvrir(!ouvert)}>Assistant dossier</button>
    <aside role={ouvert?"dialog":"complementary"} aria-modal={ouvert||undefined} className="assistant" id="assistant" aria-label="Assistant dossier" data-ouvert={ouvert}
      onKeyDown={e=>{
        if(e.key==="Escape"&&ouvert)fermer();
        if(e.key!=="Tab"||!ouvert)return;
        const cibles=Array.from(e.currentTarget.querySelectorAll<HTMLElement>("button:enabled,input:enabled,a[href]")).filter(el=>el.getClientRects().length);
        const premier=cibles[0],dernier=cibles.at(-1);
        if(e.shiftKey&&e.target===premier){e.preventDefault();dernier?.focus();}
        else if(!e.shiftKey&&e.target===dernier){e.preventDefault();premier?.focus();}
      }}>
      <header><Icone nom="etoile"/>Assistant dossier<button className="fermer-chat" type="button" onClick={fermer} aria-label="Fermer">×</button></header>
      <div className="conversation" role="log" ref={liste}>
      {!fil.length&&<p>Interrogez les revenus, les crédits ou les justificatifs. Les réponses s’appuient sur ce dossier.</p>}
      {fil.map((t,i)=><article key={i}>
        <p className="question">{t.question}</p><strong>{t.titre}</strong>
        {t.lignes.map((e,j)=><p key={j}>{e.lien?<Link prefetch={false} href={e.lien} onClick={()=>ouvrir(false)}>{e.texte}</Link>:e.texte}</p>)}
        <small>{t.ia?"Classement par IA locale":"Recherche locale · règles du dossier"}</small>
      </article>)}
      </div>
      <form onSubmit={async e=>{
        e.preventDefault();
        const question=champ.current?.value.trim();
        if(!question||attente)return;
        bloquer(true);
        try{
          const {choix,ia}=await orienter(dossier,question,profil,prioriteDialogue(question,[...noms,...codes],!!fil.at(-1)?.sujet));
          if(choix==="profil"){modifier([]);location.reload();return;}
          const tour=repondre(question,choix,fil.at(-1)?.sujet,index,noms,codes);
          // Comparer après résolution pour garder les relances dont le sens a changé.
          const precedent=kitPublic?fil.find(t=>t.question===question&&t.titre===tour.titre&&JSON.stringify([t.sujet,t.lignes])===JSON.stringify([tour.sujet,tour.lignes])):fil.at(-1);
          if(precedent?.question===question && precedent.titre===tour.titre &&
            JSON.stringify([precedent.sujet,precedent.lignes])===JSON.stringify([tour.sujet,tour.lignes])){
            liste.current?.children[fil.indexOf(precedent)]?.scrollIntoView({block:"nearest"});
          }else modifier([...(kitPublic?fil.slice(-29):fil),{...tour,ia}]);
          if(champ.current)champ.current.value="";
        }catch{modifier([{question:"",titre:"Accès ou recherche indisponible. Rechargez le dossier.",lignes:[]}]);}
        finally{bloquer(false);requestAnimationFrame(()=>champ.current?.focus());}
      }}>
        <label><span className="hors-ecran">Interroger le dossier</span><input ref={champ} autoComplete="off" name="question" list="idees" disabled={attente} maxLength={300} required placeholder="Interroger le dossier"/></label>
        <button type="submit" aria-label="Rechercher" disabled={attente}>{attente?"…":<Icone nom="envoi"/>}</button>
      </form>
      <datalist id="idees">{["Quels revenus mensuels retenus ?","Quelles pièces manquent ?","Quels crédits ?","Quelles anomalies ?","Quelles commissions ?"].map(q=><option key={q} value={q}/>)}</datalist>
    </aside>
  </>;
}
