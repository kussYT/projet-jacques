/* global modules */
const aliases={
  "next/navigation":"adaptateur","next/link":"adaptateur",
  "@/lib/estimation":"estimation","@/lib/net-verifie":"net","@/lib/questions-dossier":"questions",
  "@/lib/cabinets":"adaptateur","@/lib/journal":"adaptateur","@/lib/db":"adaptateur","@/lib/personnes":"adaptateur",
  "@/lib/acteur-demo":"adaptateur","@/lib/acces-demo":"adaptateur"
};
const chemins={icones:"icons",fragment:"fragment","preuve-panneau":"preuve",echeances:"echeances",memoire:"memoire",
  actions:"adaptateur",message:"adaptateur",orienter:"adaptateur","revoir-net":"adaptateur"};
const registre=Object.create(null);
const adaptateur={
  __esModule:true,
  default:({href,children,...props})=>{delete props.prefetch;
    if(href.startsWith("/calculatrices")&&(location.pathname.startsWith("/courtier")||location.pathname==="/cabinet"||location.search==="?vue=courtier"))href+="?vue=courtier";
    return charger("react").createElement("a",{...props,href},children);},
  usePathname:()=>location.pathname==="/"||location.pathname==="/client"?"/client/suivi/demo":location.pathname,
  useLinkStatus:()=>({pending:false}),useSearchParams:()=>new URLSearchParams(location.search),
  useRouter:()=>({refresh:()=>location.reload(),push:url=>window.epure.aller(url)}),
  choisirActeur:data=>window.epure.aller(data.get("acteur")==="courtier-nord"?"/courtier":"/client"),
  ouvrirDossier:()=>window.epure.aller("/courtier?dossier=demo"),
  inviter:async()=>window.epure.inviter(),
  orienter:async(_,question)=>({choix:charger("questions").classerQuestion(question),ia:false}),
  exigerAccesDemo:async()=>{},lireActeurDemo:async()=>location.pathname==="/agence"
    ?{role:"agence",agenceId:"agence",label:"Agence · Valenciennes"}
    :{role:"courtier",cabinetId:"demo",label:"Jacques Mullem"},
  dossiersVisiblesPour:async()=>window.statutAgence?[{nom:"Projet immobilier · Valenciennes",id:"demo",statut:window.statutAgence}]:[],
  lireJournal:async()=>[],cabinetParId:async()=>({nom:"Cabinet 3JS · Démonstration",siege:"Valenciennes"}),
  agencesDuCabinet:async()=>[{id:"agence",nom:"Valenciennes",invitationStatut:"simulée"}],
  membresDuCabinet:async()=>[{id:"jm",nom:"Jacques Mullem",role:"courtier",invitationStatut:"simulée"}],
  database:async()=>({query:async()=>({rows:[]})})
};
function charger(nom){
  if(nom.endsWith(".module.css"))return new Proxy({},{get:(_,k)=>k==="__esModule"?false:k});
  const cle=aliases[nom]||chemins[nom.split("/").pop()]||nom;
  if(cle==="adaptateur")return adaptateur;
  if(!Object.hasOwn(modules,cle))throw Error("Module hors interface : "+nom);
  if(!registre[cle]){
    const m=registre[cle]={exports:{}};
    modules[cle](m,m.exports,charger);
  }
  return registre[cle].exports;
}
charger("public");
