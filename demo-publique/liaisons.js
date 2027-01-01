/* global modules */
const aliases={
  "next/navigation":"adaptateur","next/link":"adaptateur",
  "@/lib/estimation":"estimation","@/lib/net-verifie":"net","@/lib/questions-dossier":"questions",
  "@/lib/acteur-demo":"adaptateur","@/lib/acces-demo":"adaptateur"
};
const chemins={icones:"icons",fragment:"fragment","preuve-panneau":"preuve",echeances:"echeances",memoire:"memoire",
  actions:"adaptateur",message:"adaptateur",orienter:"adaptateur","revoir-net":"adaptateur"};
const registre=Object.create(null);
const adaptateur={
  __esModule:true,
  default:({href,children,...props})=>{delete props.prefetch;return charger("react").createElement("a",{...props,href},children);},
  usePathname:()=>location.pathname==="/"||location.pathname==="/client"?"/client/suivi/demo":location.pathname,
  useLinkStatus:()=>({pending:false}),useSearchParams:()=>new URLSearchParams(location.search),
  useRouter:()=>({refresh:()=>location.reload(),push:url=>location.assign(url)}),
  choisirActeur:data=>location.assign(data.get("acteur")==="courtier-nord"?"/courtier":"/client"),
  ouvrirDossier:()=>location.assign("/courtier?dossier=demo"),
  inviter:async()=>window.epure.inviter(),
  orienter:async(_,question)=>({choix:charger("questions").classerQuestion(question),ia:false}),
  exigerAccesDemo:async()=>{},lireActeurDemo:async()=>({role:"courtier"})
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
