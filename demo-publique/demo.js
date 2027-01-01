"use strict";
const pro=location.pathname==="/courtier";
const espace=document.querySelector("#espace"),erreur=document.querySelector("#erreur");
document.querySelector('nav a[href="'+(pro?"/courtier":"/client")+'"]').setAttribute("aria-current","page");
const kit=[
 ["camille-2025-12","Camille Martin · Décembre 2025","Net imposable 2 420,00 € · Cumul annuel 28 930,00 €"],
 ["camille-2026-01","Camille Martin · Janvier 2026","Net imposable 2 430,00 €"],
 ["jordan-2026-01","Jordan Leroy · Janvier 2026","Net imposable 2 200,00 €"],
 ["avis-commun-2024","Avis commun · Revenus 2024","Revenu fiscal de référence 48 120,00 € · Hors salaire mensuel"]
];
const questions=["Quels revenus en janvier ?","Quelles pièces manquent ?","Quel est le cumul de décembre ?"];
let invitation=/^#invitation=[a-f0-9]{64}$/.test(location.hash)?location.hash.slice(12):"";
if(location.hash)history.replaceState(null,"",location.pathname);
let lien="",courant=null,occupe=false;
const bouton=(action,nom,css="")=>'<button class="'+css+'" data-action="'+action+'">'+nom+'</button>';
const preuve=id=>'<a target="_blank" rel="noopener noreferrer" href="/kit/'+id+'.pdf#page=1">Voir la page 1</a>';
const recu=id=>courant.pieces.includes(id);
function afficher(d){
  const precedent=courant;
  const actif=document.activeElement;
  const action=actif?.dataset.action;
  const index=Array.from(espace.querySelectorAll(".piece")).indexOf(actif?.closest(".piece"));
  courant=d;
  if(d?.clientSeul&&pro&&!invitation){location.replace("/client");return;}
  document.querySelector("nav").hidden=!!d?.clientSeul;
  const titre=pro?"Espace courtier":"Mon projet immobilier";
  const projet='<article class="hero"><div>Valenciennes · Résidence principale</div><div class="prix">285 000 €</div><p>Apport de 45 000 €</p><strong>Camille Martin et Jordan Leroy</strong></article>';
  if(invitation){
    espace.innerHTML='<h1>Invitation à la démonstration</h1>'+projet+bouton("rejoindre","Ouvrir le dossier fictif");
    return;
  }
  if(!d){
    espace.innerHTML='<h1>'+titre+'</h1><div class="colonnes"><div>'+projet+'</div><article><h2>Découvrir Épure</h2><p>Complétez un dossier fictif, puis changez de rôle pour vérifier les justificatifs et suivre la pré-étude.</p>'+bouton("nouveau","Créer le dossier fictif")+'</article></div>';
    return;
  }
  const n=d.pieces.length,editable=["Brouillon","Complément demandé"].includes(d.statut);
  const pieces=kit.map(([id,nom,info])=>'<div class="piece"><div class="ligne"><h3>'+nom+'</h3><strong>'+(recu(id)?"Reçu":"À déposer")+'</strong></div>'+
    (recu(id)?'<p>'+info+'</p>'+preuve(id):!pro&&editable?bouton("kit/"+id,"Utiliser le spécimen")+' <a download href="/kit/'+id+'.pdf">Télécharger le PDF</a><label><small>Réimporter uniquement ce PDF du kit</small><input type="file" accept="application/pdf" data-piece="'+id+'"></label>':"")+'</div>').join("");
  let actions=bouton("actualiser","Actualiser","secondaire");
  if(!pro&&editable&&d.transmissible)actions+=bouton("transmettre","Transmettre au courtier");
  if(pro&&d.statut==="Transmis")actions+=bouton("examiner","Commencer la vérification");
  if(pro&&d.statut==="En analyse")actions+=n===kit.length?bouton("valider","Valider la pré-étude"):bouton("demander","Demander les pièces manquantes");
  if(pro&&d.statut==="Brouillon"&&(d.invitable||lien))actions+=lien?'<label>Invitation à usage unique · autre session · 10 min maximum<input id="lien" readonly></label>':bouton("inviter","Créer une invitation");
  if(d.message)actions+="<p>Message reçu · Merci de vérifier les pièces déposées.</p>";
  else if(!pro&&d.statut!=="Pré-étude validée")actions+=bouton("message","Demander une vérification","secondaire");
  const chat=pro?'<hr><h2>Assistant dossier</h2><small>Réponses de démonstration à partir des spécimens reçus.</small><div id="fil" role="log"></div>'+questions.map((q,i)=>bouton("question/"+i,q,"secondaire")).join(""):"";
  espace.innerHTML='<div class="ligne"><h1>'+titre+'</h1><span class="pastille">'+d.statut+'</span></div><div class="colonnes"><div>'+projet+'<article><h2>Justificatifs · '+n+' sur 4</h2><progress max="4" value="'+n+'"></progress>'+pieces+'</article></div><aside><h2>Suivi du dossier</h2><p>Les données de ce scénario sont fictives. Les deux rôles sont simulés.</p><div class="ligne">'+actions+'</div>'+(d.clientSeul?"":'<p><a href="'+(pro?"/client":"/courtier")+'">Passer côté '+(pro?"client":"courtier")+' →</a></p>')+chat+'</aside></div>';
  const reprise=document.createElement("div");
  reprise.innerHTML=bouton("recommencer","Nouveau test client","secondaire");
  if(d.clientSeul)reprise.insertAdjacentHTML("beforeend","<small>Pour refaire un test avec le courtier, demandez une nouvelle invitation.</small>");
  espace.querySelector("h1").parentElement.after(reprise);
  if(precedent){
    const lignes=espace.querySelectorAll(".piece");
    lignes.forEach((ligne,i)=>{
      if(recu(kit[i][0])&&!precedent.pieces.includes(kit[i][0]))ligne.classList.add("reception");
    });
    if(precedent.statut!==d.statut)espace.querySelector(".pastille").classList.add("reception");
    if(action||index>=0){
      const cible=Array.from(espace.querySelectorAll("button")).find(b=>b.dataset.action===action)
        ?? lignes[index]?.querySelector("a") ?? espace.querySelector("#lien,aside button");
      cible?.focus({preventScroll:true});
    }
  }else espace.classList.add("entree");
  if(document.querySelector("#lien"))document.querySelector("#lien").value=lien;
}
function repondre(i){
  const fil=document.querySelector("#fil");
  const existante=document.getElementById("reponse-"+i);
  if(existante){
    existante.focus({preventScroll:true});
    existante.scrollIntoView({block:"nearest"});
    return;
  }
  const manquants=kit.filter(([id])=>!recu(id));
  const reponse=i===1?(manquants.map(p=>p[1]).join(" · ")||"Tous les spécimens sont reçus.") :
    (i===0?[kit[1],kit[2]]:[kit[0]]).map(([id,nom,info])=>nom+" · "+(recu(id)?info+" "+preuve(id):"Pièce manquante")).join("<br>");

  fil.insertAdjacentHTML("beforeend",'<p tabindex="-1" id="reponse-'+i+'"><b>'+questions[i]+"</b>"+reponse+"</p>");
  fil.scrollTop=fil.scrollHeight;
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
  try{
    if(action.startsWith("question/"))return repondre(Number(action.split("/")[1]));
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
    const rep=await fetch("/api/demo/"+(lecture?"etat":action),lecture?{}:{method:"POST",headers,body:fichier});
    const resultat=await rep.json();
    if(action==="rejoindre"&&rep.status===410){
      invitation="";
      afficher(courant);
      erreur.textContent=resultat.erreur+" Demandez un nouveau lien ou lancez un test indépendant.";
      return;
    }
    if(!rep.ok)throw Error(resultat.erreur);
    if(action==="rejoindre")invitation="";
    if(action==="nouveau"||resultat.dossier?.invitable||resultat.dossier?.statut!=="Brouillon")lien="";
    if(resultat.invitation)lien=location.origin+"/client#invitation="+resultat.invitation;
    if(reprise&&pro){location.assign("/client");return;}
    if(reprise)courant=null;
    afficher(resultat.dossier??(resultat.invitation?courant:null));
    if(reprise){
      const titre=espace.querySelector("h1");
      titre.tabIndex=-1;
      titre.focus({preventScroll:true});
      window.scrollTo(0,0);
    }
  }catch(e){erreur.textContent=e.message;erreur.scrollIntoView();}
  finally{occupe=false;espace.removeAttribute("aria-busy");}
}
espace.addEventListener("click",e=>{const action=e.target.dataset.action;if(action)agir(action);});
espace.addEventListener("change",e=>{
  const id=e.target.dataset.piece,fichier=e.target.files?.[0];
  if(id&&fichier){e.target.value="";agir("depot/"+id,fichier);}
});
agir("actualiser");

// Un second lien ouvert sur /client dans le même onglet ne recharge pas le document.
window.addEventListener("hashchange",()=>{
  if(/^#invitation=[a-f0-9]{64}$/.test(location.hash))location.reload();
});
