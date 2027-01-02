"use strict";
const pro=location.pathname==="/courtier";
const espace=document.querySelector("#espace"),erreur=document.querySelector("#erreur");
const kit=[
 ["camille-2025-12","Camille Martin · Décembre 2025","Net imposable 2 420,00 € · Cumul annuel 28 930,00 €"],
 ["camille-2026-01","Camille Martin · Janvier 2026","Net imposable 2 430,00 €"],
 ["jordan-2026-01","Jordan Leroy · Janvier 2026","Net imposable 2 200,00 €"],
 ["avis-commun-2024","Avis commun · Revenus 2024","Revenu fiscal de référence 48 120,00 € · Hors salaire mensuel"]
];
let invitation=/^#invitation=[a-f0-9]{64}$/.test(location.hash)?location.hash.slice(12):"";
if(location.hash)history.replaceState(null,"",location.pathname);
let lien="",courant=null,occupe=false;
function afficher(d){
  courant=d;
  if(d?.clientSeul&&!invitation&&!["/","/client","/client/suivi/demo","/calculatrices","/calculatrices/regroupement"].includes(location.pathname)){
    location.replace("/client");return;
  }
  window.rendre({d,kit,lien,invitation:!!invitation,agir});
}
window.epure={aller,inviter:async()=>{
  if(!courant)await agir("nouveau");
  if(courant&&!lien)await agir("inviter");
  if(!lien)throw Error("Invitation indisponible");
  return lien.slice(location.origin.length);
}};
const retour=document.querySelector("#retour-action");
let expiration;
function confirmer(action){
  const texte=action.startsWith("nouveau")?"Dossier fictif créé":action.startsWith("depot/")?"Spécimen ajouté":({
    valider:"Pré-étude fictive validée",transmettre:"Transmission simulée",demander:"Demande simulée",
    examiner:"Vérification commencée",message:"Message simulé",inviter:"Invitation créée",rejoindre:"Dossier ouvert"
  })[action];
  if(!texte)return;
  clearTimeout(expiration);
  retour.textContent="✓  "+texte;
  expiration=setTimeout(()=>{retour.textContent="";},2100);
}
async function agir(action,fichier,avis){
  if(occupe)return;
  const reprise=action==="recommencer";
  if(reprise){
    if(!window.confirm("Démarrer un test indépendant avec un dossier vide ? Ce navigateur quittera le dossier actuel. Les autres participants le conservent."))return;
    action="nouveau";
  }
  if(typeof lecture!=="undefined"&&lecture){lecture.abort();lecture=null;revision++;}
  occupe=true;
  espace.setAttribute("aria-busy","true");
  erreur.textContent="";
  retour.textContent="";
  try{
    if(action.startsWith("kit/")){
      const id=action.split("/")[1];
      fichier=await (await fetch("/kit/"+id+".pdf")).blob();
      action="depot/"+id;
    }
    const headers={"X-Epure-Demo":"1"};
    if(avis)headers["X-Avis"]=avis;
    if(action==="rejoindre")headers["X-Invitation"]=invitation;
    if(fichier){
      if(fichier.size>65536||fichier.type!=="application/pdf")throw Error("Seul le PDF fourni pour cette rubrique est accepté.");
      if(!crypto.subtle)throw Error("Un contexte sécurisé est requis pour vérifier le spécimen.");
      const empreintes=await (await fetch("/kit/empreintes.json")).json();
      const sha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await fichier.arrayBuffer())),b=>b.toString(16).padStart(2,"0")).join("");
      if(empreintes[action.slice(6)]!==sha)throw Error("Ce fichier ne correspond pas au spécimen attendu. Aucun fichier transmis.");
      headers["Content-Type"]="application/pdf";
    }
    const lecture=action==="actualiser";
    const rep=await fetch("/api/demo/"+(lecture?(location.pathname==="/agence"?"agence":"etat"):action),lecture?{}:{method:"POST",headers,body:fichier});
    const resultat=await rep.json();
    if(action==="rejoindre"&&rep.status===410){
      invitation="";
      afficher(courant);
      erreur.textContent=resultat.erreur+" Demandez un nouveau lien ou lancez un test indépendant.";
      return;
    }
    if(!rep.ok)throw Error(resultat.erreur);
    if(action==="rejoindre")invitation="";
    if(action.startsWith("nouveau")||resultat.dossier?.invitable||resultat.dossier?.statut!=="Brouillon")lien="";
    if(resultat.invitation)lien=location.origin+"/client#invitation="+resultat.invitation;
    if(reprise){location.replace("/client");return;}
    if(action.startsWith("nouveau")||action==="rejoindre"){
      const avant=espace.querySelector(".visuel-bien")?.getBoundingClientRect();
      window.apresRoute=()=>{
        const bien=espace.querySelector(".bien");
        if(!bien||!avant||reduit()||!bien.animate)return;
        const cible=bien.getBoundingClientRect();
        if(!cible.width||!cible.height)return;
        bien.animate([{transformOrigin:"top left",transform:"translate("+(avant.left-cible.left)+"px,"+(avant.top-cible.top)+"px) scale("+avant.width/cible.width+","+avant.height/cible.height+")"},{transformOrigin:"top left",transform:"none"}],{duration:370,easing:"cubic-bezier(.18,.82,.22,1)"});
      };
    }
    afficher(resultat.dossier??(resultat.invitation?courant:null));
    confirmer(action);
    if(action.startsWith("depot/"))requestAnimationFrame(()=>{
      espace.querySelector(".recu-kit[open] .preuve-recue")?.focus({preventScroll:true});
    });
    return true;
  }catch(e){
    if(espace.querySelector(".squelette")){
      const retry=document.createElement("button");
      retry.textContent="Réessayer";
      retry.onclick=()=>location.reload();
      espace.replaceChildren(retry);
    }
    erreur.textContent=e.message;if(!action.startsWith("depot/")||!espace.querySelector(".import-kit"))erreur.scrollIntoView({block:"nearest"});
    return false;}
  finally{occupe=false;espace.removeAttribute("aria-busy");}
}

// Un second lien ouvert sur /client dans le même onglet ne recharge pas le document.
window.addEventListener("hashchange",()=>{
  if(/^#invitation=[a-f0-9]{64}$/.test(location.hash))location.reload();
});

const pages=new Set(["/","/client","/client/suivi/demo","/courtier","/courtier?dossier=demo","/courtier?vue=clients","/calculatrices","/calculatrices/regroupement","/calculatrices?vue=courtier","/calculatrices/regroupement?vue=courtier","/demo-acteur"]);
const reduit=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
let route=location.pathname+location.search,revision=0,lecture;
function glisser(element,direction){
  if(!element?.animate||reduit())return;
  element.animate([
    {translate:direction*32+"px 0",opacity:.48},
    {translate:direction*-1.2+"px 0",opacity:1,offset:.8},
    {translate:"0 0",opacity:1}
  ],{duration:360,easing:"cubic-bezier(.19,.82,.24,1)"});
}
function possible(dest){
  return pages.has(route)&&pages.has(dest)&&!invitation&&!courant?.clientSeul;
}
async function aller(dest,retour=false){
  if(!possible(dest)||occupe){
    if(retour)location.reload();else location.assign(dest);
    return;
  }
  const tour=++revision;
  lecture?.abort();
  lecture=new AbortController();
  const indicateur=setTimeout(()=>espace.setAttribute("aria-busy","true"),160);
  try{
    const rep=await fetch("/api/demo/etat",{signal:lecture.signal});
    if(!rep.ok)throw Error();
    const etat=await rep.json();
    if(tour!==revision)return;
    if(!retour&&dest!==location.pathname+location.search+location.hash)history.pushState(null,"",dest);
    route=dest;
    lien="";
    erreur.textContent="";
    window.apresRoute=()=>{
      if(tour!==revision)return;
      const titre=espace.querySelector("h1");
      if(titre){titre.tabIndex=-1;titre.focus({preventScroll:true})}
      if(!location.hash)window.scrollTo({top:0,behavior:"instant"});
      else document.getElementById(location.hash.slice(1))?.scrollIntoView({behavior:"instant"});
      if(!retour){
        const cible=espace.querySelector(".bureau,.bien,.montants")||espace.firstElementChild;
        glisser(cible,1);
      }
    };
    afficher(etat.dossier??null);
  }catch(e){
    if(e.name!=="AbortError"&&tour===revision)location.replace(dest);
  }finally{
    clearTimeout(indicateur);
    if(tour===revision){lecture=null;espace.removeAttribute("aria-busy")}
  }
}
document.addEventListener("click",e=>{
  const a=e.target.closest("a[href]");
  if(!a||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||a.target||a.hasAttribute("download")||a.origin!==location.origin||a.hash)return;
  const dest=a.pathname+a.search;
  if(!possible(dest)||occupe)return;
  e.preventDefault();
  aller(dest);
});
window.addEventListener("popstate",()=>{
  const dest=location.pathname+location.search;
  if(dest!==route)aller(dest,true);
  else if(lecture){lecture.abort();revision++;lecture=null;espace.removeAttribute("aria-busy")}
});

agir("actualiser");

document.querySelector("#barre").addEventListener("click",e=>{
  if(e.target.id==="barre")document.querySelector("#menu-epure[aria-expanded=true]")?.click();
});

setInterval(async()=>{
  if(!courant||occupe||lecture||document.hidden||invitation||location.pathname==="/agence")return;
  const avant=courant,chemin=location.href;
  try{
    const r=await fetch("/api/demo/etat");
    if(!r.ok)return;
    const {dossier}=await r.json();
    if(avant!==courant||chemin!==location.href||occupe||lecture)return;
    if(!dossier){location.reload();return}
    if(JSON.stringify(avant)!==JSON.stringify(dossier))afficher(dossier);
  }catch{/* Le bouton Actualiser reste disponible. */}
},4500);

window.lireSpecimen=async(id,page,canvas,actif)=>{
  const rep=await fetch("/apercu/"+id+"/"+page);
  if(!rep.ok)throw Error();
  const image=await createImageBitmap(await rep.blob());
  try{
    if(actif()){
      canvas.width=image.width;canvas.height=image.height;
      canvas.getContext("2d").drawImage(image,0,0);
      canvas.dataset.page=String(page);
    }
    return Number(rep.headers.get("X-Pages"));
  }finally{image.close()}
};
