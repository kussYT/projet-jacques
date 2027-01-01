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
window.epure={inviter:async()=>{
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
async function agir(action,fichier){
  if(occupe)return;
  const reprise=action==="recommencer";
  if(reprise){
    if(!window.confirm("Démarrer un test indépendant avec un dossier vide ? Ce navigateur quittera le dossier actuel. Les autres participants le conservent."))return;
    action="nouveau";
  }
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
    afficher(resultat.dossier??(resultat.invitation?courant:null));
    confirmer(action);
    return true;
  }catch(e){
    if(espace.querySelector(".squelette")){
      const retry=document.createElement("button");
      retry.textContent="Réessayer";
      retry.onclick=()=>location.reload();
      espace.replaceChildren(retry);
    }
    erreur.textContent=e.message;erreur.scrollIntoView({block:"nearest"});
    return false;}
  finally{occupe=false;espace.removeAttribute("aria-busy");}
}
agir("actualiser");

// Un second lien ouvert sur /client dans le même onglet ne recharge pas le document.
window.addEventListener("hashchange",()=>{
  if(/^#invitation=[a-f0-9]{64}$/.test(location.hash))location.reload();
});
