"use client";
import {montantCentimes} from "@/lib/net-verifie";
import Icone from "../icones";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { revoirNet } from "./revoir-net";

export type PreuveSelection = {
  bulletin:boolean;
  employeur:string|null;
  contrat:string|null;
  entree:string|null;
  cumul:number|null;
  nature:"avant"|"imposable"|null;
  documents:{id:string;nom:string;pages:number[]}[];
  fichierId: string;
  page: number;
  totalPages: number;
  mediaType: string;
  libelle: string;
  titulaire: string | null;
  mois: string | null;
  citation: string | null;
  proposition: string | null;
  versionInterpretation: string;
  decisionHumaine: {
    montant: string | null;
    citation: string | null;
    decision: string;
  } | null;
};

export default function PreuvePanneau({
  dossierId,
  preuve,
  exemple=false,
}: {
  exemple?:boolean;
  dossierId: string;
  preuve: PreuveSelection | null;
}) {
  const router = useRouter();
  const panneau = useRef<HTMLElement>(null);
  useEffect(() => {
    if(panneau.current) window.scrollTo({top:0,behavior:"instant"});
  }, [preuve?.fichierId, preuve?.page]);
  const [erreur, setErreur] = useState(false);
  const montant = useRef<HTMLInputElement>(null);
  const [modifie,modifier]=useState(false);
  const [zoom, setZoom] = useState(1);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  if (!preuve) {
    return (
      <aside className="preuve-panneau preuve-vide" aria-label="Panneau de preuve">
        <h2>Preuve</h2>
        <p className="muted">Cliquez un montant ou un prénom pour ouvrir la pièce source à droite.</p>
      </aside>
    );
  }

  const src = exemple?"/specimen-thomas.svg":`/document-analyse/${preuve.fichierId}#page=${preuve.page}`;
  const euros = (n:number)=>n.toLocaleString("fr-FR",{style:"currency",currency:"EUR"});
  const periode=preuve.mois && /^\d{4}-(0[1-9]|1[0-2])$/.test(preuve.mois)
    ? new Date(preuve.mois+"-01T12:00:00Z").toLocaleDateString("fr-FR",{month:"long",year:"numeric",timeZone:"UTC"}).replace(/^./,s=>s.toUpperCase()) : "Période à vérifier";
  const pages=preuve.documents.find(d=>d.id===preuve.fichierId)?.pages ?? [preuve.page];
  const index=pages.indexOf(preuve.page);
  const aller=(id:string,page:number)=>router.push("/courtier?"+new URLSearchParams({dossier:dossierId,preuve:id,page:String(page)}));
  const initial=preuve.decisionHumaine ? preuve.decisionHumaine.montant : preuve.proposition;
  const ligne=preuve.decisionHumaine?.citation ?? preuve.citation ?? "";
  const libelle=preuve.decisionHumaine ? "Montant retenu" : preuve.nature==="imposable" ? "Net imposable" : preuve.nature==="avant" ? "Net avant impôt" : "Montant à vérifier";
  const lecture=preuve.bulletin && !preuve.decisionHumaine && preuve.nature ? "&ligne="+preuve.nature : "";
  return (
    <aside ref={panneau} className={"preuve-panneau"+(preuve.bulletin?" paie":" autre-piece")} aria-label="Panneau de preuve">
      <div className="lecteur">
        <div className="outils-pdf">
          <div className="choix-pdf">
            <Icone nom="pieces"/>
            <select aria-label="Document à consulter" value={preuve.fichierId} title={preuve.libelle}
              onChange={e=>{const d=preuve.documents.find(d=>d.id===e.target.value);if(d)aller(d.id,d.pages[0]);}}>
              {preuve.documents.map(d=><option key={d.id} value={d.id}>{d.id===preuve.fichierId&&preuve.bulletin?"Bulletin · "+periode:d.nom}</option>)}
            </select>
          </div>
          <div>
            <button type="button" disabled={index<=0} onClick={()=>aller(preuve.fichierId,pages[index-1])} aria-label="Page précédente">‹</button>
            <a href={src} title="Ouvrir la pièce originale" target="_blank" rel="noreferrer">{preuve.page} / {preuve.totalPages}</a>
            <button type="button" disabled={index<0||index>=pages.length-1} onClick={()=>aller(preuve.fichierId,pages[index+1])} aria-label="Page suivante">›</button>
          </div>
          <div>
            <button type="button" disabled={zoom<=.6} onClick={()=>setZoom(z=>Math.max(.6,Math.round((z-.2)*10)/10))} aria-label="Zoom arrière">−</button>
            <select aria-label="Zoom" value={zoom} onChange={e=>setZoom(Number(e.target.value))}>
              {Array.from({length:10},(_,i)=><option key={i} value={(6+i*2)/10}>{60+i*20} %</option>)}
            </select>
            <button type="button" disabled={zoom>=2.4} onClick={()=>setZoom(z=>Math.min(2.4,Math.round((z+.2)*10)/10))} aria-label="Zoom avant">+</button>
          </div>
        </div>
        <div className="preuve-cadre" style={{ ["--preuve-zoom" as string]: String(zoom) }}>
          {erreur ? <p role="alert">Aperçu indisponible. <a href={src} target="_blank" rel="noreferrer">Ouvrir la pièce</a></p> : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={exemple?src:`/document-analyse/${preuve.fichierId}?apercu=${preuve.page}${lecture}`} onError={()=>setErreur(true)} alt={preuve.libelle} className="preuve-media" />
          )}
        </div>
      </div>
      <section className="preuve-correction">
        <h2>{preuve.titulaire ?? "Titulaire à vérifier"}</h2>
        <span className="hors-ecran">{preuve.mois} · page {preuve.page}</span>
        {!preuve.bulletin ? <><p>{preuve.libelle}</p><p>{preuve.citation}</p>
          <button type="button" onClick={()=>router.push("/courtier?dossier="+dossierId)}>Fermer</button></> :
        <form className="form-revue-net"
          onSubmit={(event) => {
            event.preventDefault();
            const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
            const form = new FormData(event.currentTarget, submitter);
            if (!form.get("decision") && submitter?.value) form.set("decision", submitter.value);
            if(exemple) {
              const saisie=String(form.get("montant")??"").trim();
              const centimes=montantCentimes(/[,.]/.test(saisie)?saisie:saisie+",00");
              setMessage(form.get("decision")==="illisible"?"Spécimen marqué illisible.":centimes==null||!String(form.get("citation")??"").trim()?"Vérifiez le montant et la ligne.":"Exemple validé · "+euros(centimes)+" · sans enregistrement");
              return;
            }
            startTransition(async () => {
              try {
                await revoirNet(preuve.fichierId, preuve.page, preuve.versionInterpretation, form);
                setMessage("Décision enregistrée.");
                router.refresh();
              } catch {
                setMessage("Enregistrement impossible — vérifiez le montant et la ligne source.");
              }
            });
          }}
        >
          <label>Employeur<output>{preuve.employeur||"Non identifié"}</output></label>
          <label>Contrat<output title="Situation déclarée dans le dossier">{preuve.contrat||"À vérifier"}</output></label>
          <label>Date d’entrée<output title="Date déclarée dans le dossier"><Icone nom="agenda"/>{preuve.entree||"À vérifier"}</output></label>
          <label>{libelle}
            <input ref={montant} name="montant" inputMode="decimal" onChange={()=>{modifier(true);setMessage("");}}
              defaultValue={initial==null?"":euros(Number(initial))}/>
          </label>
          <label>Cumul annuel<output>{preuve.cumul==null?"Non identifié":euros(preuve.cumul/100)}</output></label>
          <details hidden={exemple&&!modifie} open={!ligne||modifie}>
            <summary>Ligne source et vérification</summary>
            <small>Contrat et date issus du dossier déclaré. Vérifiez la pièce avant de valider.</small>
            <label>Ligne du bulletin<input name="citation" maxLength={300} defaultValue={ligne} onChange={()=>modifier(true)}/></label>
            <button type="submit" name="decision" value="illisible" className="secondary" disabled={pending}>Signaler comme illisible</button>
          </details>
          {preuve.decisionHumaine && <small>Décision enregistrée · {initial==null?"Illisible":euros(Number(initial))}</small>}
          <p aria-live="polite">{message}</p>
          <div className="actions-paie">
            <button type="button" className="secondary" onClick={()=>{modifier(true);montant.current?.select();}}>Corriger</button>
            <button type="submit" name="decision" value={modifie||preuve.decisionHumaine||!initial?"corriger":"confirmer"} disabled={pending}>{pending?"En cours…":"Valider"}</button>
          </div>
        </form>}
      </section>
    </aside>
  );
}
