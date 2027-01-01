"use client";
import {useRouter} from "next/navigation";
import {useEffect,useState,useRef} from "react";
import Icone from "../../../icones";
import {useFragment} from "../../../fragment";
import {envoyerPiece} from "./actions";
import {publier} from "./message";

type Piece={cle:string;nom:string;recu:boolean;reserve?:string|null;verifiee:boolean};
type Props={actionKit?:(cle:string)=>React.ReactNode;ville?:string;kitPublic?:boolean;id:string;nom:string;prix:number;statut:string;cabinet:string;date:string;personnes:string[];pieces:Piece[];evenements:{label:string;date:string;message:string|null}[]};
export default function SuiviMobile({actionKit,ville,kitPublic,id,nom,prix,statut,cabinet,date,personnes,pieces,evenements}:Props){
  const router=useRouter();
  const fragment=useFragment();
  const [dernier,memoriser]=useState("");
  const hash=fragment||dernier;
  useEffect(()=>{
    if(!fragment && dernier) location.hash=dernier;
  },[fragment,dernier]);
  const vue=hash==="#pieces"?1:hash==="#messages"?2:0;
  const [filtre,choisir]=useState(0);
  const [cle,cibler]=useState("");
  const [info,notifier]=useState("");
  const [busy,attendre]=useState(false);
  const photo=useRef<HTMLInputElement>(null), fichier=useRef<HTMLInputElement>(null);
  const personne=(p:Piece)=>/^(commun_|joint_|credit_|compte_joint)/.test(p.cle)?0:p.cle.startsWith("co_")?2:1;
  const visibles=pieces.filter(p=>!filtre||!personne(p)||personne(p)===filtre);
  const manque=pieces.filter(p=>!p.recu).length;
  const attente=visibles.filter(p=>!p.recu);
  const cible=attente.find(p=>p.cle===cle)??attente[0];
  const journal=evenements.filter(e=>!e.message);
  async function joindre(input:HTMLInputElement){
    const piece=input.files?.[0];
    if(!piece||!cible||busy)return;
    if(!window.confirm("Envoyer "+piece.name+" comme "+cible.nom+" ? Confirme que le fichier est fictif.")){input.value="";return;}
    const data=new FormData();
    data.set(cible.cle,piece);
    input.value="";
    attendre(true);
    try{const r=await envoyerPiece(id,cible.cle,data);notifier(r.erreur||"Pièce déposée · "+cible.nom);}
    catch{notifier("Échec du dépôt. Réessaie.");}finally{attendre(false);}
  }
  return <div className="mobile-client" data-vue={vue}>
    <span className="pastille-client">{personnes[0].split(/\s+/).slice(0,2).map(n=>n[0]).join("").toUpperCase()}</span>
    <h1>{["Mon projet immobilier","Mes justificatifs","Messages"][vue]}</h1>
    {vue===0?<><div className="bien">{ville&&<span>{ville}</span>}<strong>{prix.toLocaleString("fr-FR")} €</strong>Prix du bien</div>
      <section><h2>Suivi de mon dossier</h2>
        <ol>{[{label:"Dossier créé",date},...journal].map((e,i)=><li key={i}><Icone nom="ok"/><span>{e.label}<small>{e.date}</small></span></li>)}
          <li className="actuel"><Icone nom="suivi"/>{statut}</li></ol>
        <a className="piece-action" href="#pieces" onClick={()=>memoriser("#pieces")}><Icone nom="depot"/>{manque?manque+(manque===1?" justificatif à ajouter":" justificatifs à ajouter"):"Voir mes justificatifs"} ›</a>
      </section>
      <section><h2>Mon courtier</h2><p>{cabinet}</p><a className="button" href="#messages" onClick={()=>memoriser("#messages")}><Icone nom="message"/>Envoyer un message</a></section>
    </>:vue===1?<><p>{nom}</p>
      <section><div className="compteur"><progress max={pieces.length||1} value={pieces.length-manque}/><b>{pieces.length-manque} sur {pieces.length}</b></div>{manque?"Encore "+manque+(manque===1?" pièce à déposer":" pièces à déposer"):"Tous les emplacements sont remplis."} <small>Les dépôts sont comptés avant contrôle.</small></section>
      <div className="filtres">{["Tous",...personnes].map((n,i)=><button key={i} aria-pressed={i===filtre} onClick={()=>choisir(i)}>{n.split(" ")[0]}</button>)}</div>
      {attente.map(p=>actionKit?<details className="depot-direct" key={p.cle} name="specimens">
        <summary><Icone nom="depot"/><span>{p.nom}<small>{personnes[personne(p)-1]||"Foyer"}</small></span><b>À déposer</b></summary>
        {actionKit(p.cle)}
      </details>:<button type="button" className="piece-mobile" key={p.cle} onClick={()=>cibler(p.cle)} aria-pressed={p===cible}><Icone nom="depot"/><span>{p.nom}<small>{personnes[personne(p)-1]||"Foyer"}</small></span><b>À déposer</b>›</button>)}
      {(!kitPublic||visibles.some(p=>p.recu))&&<h2>Déjà déposés</h2>}
      {visibles.filter(p=>p.recu).map(p=><details key={"recu-"+p.cle}><summary><Icone nom={p.reserve&&!p.verifiee?"alerte":"ok"}/>{p.nom} · {p.verifiee?"Vérifié":p.reserve?"À vérifier":"Reçu"}</summary>{personnes[personne(p)-1]||"Foyer"} · {p.verifiee?"Contrôle effectué":p.reserve||"Réception enregistrée, contrôle par le courtier à suivre."}{actionKit?.(p.cle)}</details>)}
      {!kitPublic&&cible&&statut!=="Pré-étude validée"&&<><p>Pour « {cible.nom} » · données fictives uniquement</p>
        <input hidden ref={photo} type="file" accept="image/jpeg,image/png" capture="environment" onChange={e=>joindre(e.currentTarget)}/>
        <input hidden ref={fichier} type="file" accept=".pdf,.jpeg,.jpg,.png" onChange={e=>joindre(e.currentTarget)}/>
        <button disabled={busy} onClick={()=>photo.current?.click()}><Icone nom="photo"/>Prendre une photo</button>
        <button className="secondary" disabled={busy} onClick={()=>fichier.current?.click()}><Icone nom="depot"/>Importer un fichier</button>
        <small>PDF, JPEG ou PNG · confirmation avant envoi</small></>}
      <p role="status">{busy?"Envoi…":info}</p>
    </>:<section><h2>{cabinet}</h2>
      {evenements.filter(e=>e.message).map((e,i)=><p key={i}><small>{e.label} · {e.date}</small>{e.message}</p>)}
      {kitPublic?<a className="button" href="#detail-suivi">Voir les actions du dossier</a>:<form onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;attendre(true);try{await publier(id,new FormData(form));form.reset();location.hash="messages";router.refresh();notifier("Message ajouté au dossier.");}catch{notifier("Envoi impossible.");}finally{attendre(false);}}}>
        <label>Message fictif au courtier<textarea required name="texte" maxLength={1000}/></label>
        <button disabled={busy}>Envoyer</button><p role="status">{info}</p>
      </form>}</section>}
    <a className="details-mobile" href="#detail-suivi" onClick={()=>memoriser("")}>Détail des pièces et analyse →</a><div className="pied-mobile">{["Projet","Documents","Messages"].map((n,i)=><a key={n} aria-current={i===vue?"page":undefined} href={["#projet","#pieces","#messages"][i]} onClick={()=>{memoriser(["#projet","#pieces","#messages"][i]);notifier("");window.scrollTo(0,0);}}><Icone nom={i===0?"accueil":i===1?"pieces":"message"}/>{n}</a>)}</div>
  </div>;
}
