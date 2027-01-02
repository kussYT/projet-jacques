import {fileURLToPath} from "node:url";
import {interfacePublique,stylesPublics} from "./interface.mjs";
import {createServer} from "node:http";
import {createHash,randomBytes} from "node:crypto";
import {readFileSync} from "node:fs";
import {specimens} from "./specimens.mjs";

const lire=chemin=>readFileSync(new URL(chemin,import.meta.url));
const empreinte=octets=>createHash("sha256").update(octets).digest("hex");
const jeton=()=>randomBytes(32).toString("hex");
const minute=60000;
function quota(n){
  let debut=Date.now(),compteur=0;
  return ()=>{
    if(Date.now()-debut>=minute){debut=Date.now();compteur=0;}
    return ++compteur<=n;
  };
}

// PDF.js requiert un slash final même sous Windows. Son lecteur Node attend un chemin local.
export const polices=fileURLToPath(new URL("./standard_fonts/",import.meta.resolve("pdfjs-dist/package.json"))).replaceAll("\\","/");
export async function rendre(pdf){
  const {createCanvas}=await import("@napi-rs/canvas");
  const {getDocument}=await import("pdfjs-dist/legacy/build/pdf.mjs");
  const job=getDocument({data:new Uint8Array(pdf),standardFontDataUrl:polices,useSystemFonts:false,isEvalSupported:false});
  try{
    const doc=await job.promise;
    const images=[];
    if(!doc.numPages)throw Error("PDF sans page");
    for(let i=1;i<=doc.numPages;i++){
      const page=await doc.getPage(i),viewport=page.getViewport({scale:2});
      const canvas=createCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height));
      await page.render({canvasContext:canvas.getContext("2d"),viewport}).promise;
      images.push(canvas.toBuffer("image/png"));
    }
    return images;
  }finally{await job.destroy?.()}
}

export function serveurPublic(maintenant=Date.now){
  if(process.env.EPURE_PUBLIC_DEMO!=="true"||process.env.DATABASE_URL)throw Error("Processus public isolé sans DATABASE_URL requis");
  const routes=new Map();
  const html=lire("index.html");
  for(const chemin of ["/","/client","/client/suivi/demo","/courtier","/courtier?dossier=demo","/courtier?vue=clients","/courtier/exemple","/calculatrices","/calculatrices/regroupement","/calculatrices?vue=courtier","/calculatrices/regroupement?vue=courtier","/agence","/agence?dossier=demo","/cabinet","/demo-acteur"])routes.set(chemin,["text/html; charset=utf-8",html]);
  routes.set("/demo.css",["text/css",stylesPublics()]);
  routes.set("/demo.js",["text/javascript",lire("demo.js")]);
  routes.set("/kit/empreintes.json",["application/json",JSON.stringify(specimens)]);
  routes.set("/maison-epure.svg",["image/svg+xml",lire("../public/maison-epure.svg")]);
  routes.set("/interface.js",["text/javascript",interfacePublique()]);
  routes.set("/specimen-thomas.svg",["image/svg+xml",lire("../public/specimen-thomas.svg")]);
  const kit=new Map();
  for(const [id,sha] of Object.entries(specimens)){
    const pdf=lire("../fixtures/preuve-clic/"+id+".pdf");
    if(pdf.length>65536||empreinte(pdf)!==sha)throw Error("Spécimen absent ou modifié : "+id);
    kit.set("/api/demo/depot/"+id,{sha,taille:pdf.length,id});
    routes.set("/kit/"+id+".pdf",["application/pdf",pdf]);
  }
  // Only immutable catalogue bytes, already checked above. At most four renders.
  const apercus=new Map();

  const sessions=new Map(),invitations=new Map();
  function expirer(){
    for(const [id,{d}] of sessions)if(d.fin<=maintenant())sessions.delete(id);
    for(const [id,d] of invitations)if(d.expiration<=maintenant()||d.fin<=maintenant()){d.invite=false;invitations.delete(id);}
  }
  const minuterie=setInterval(expirer,minute).unref();
  const requetes=quota(1800),creer=quota(30),inviter=quota(30),depot=quota(120),muter=quota(240);
  const actions=new Set(["nouveau","nouveau-ancien","nouveau-neuf","nouveau-solo","revoir","inviter","rejoindre","transmettre","examiner","valider","demander","message"]);
  const serveur=createServer({requestTimeout:10000,headersTimeout:5000,maxHeaderSize:8192},async(req,res)=>{
    res.setHeader("Cache-Control","private, no-store");
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Referrer-Policy","no-referrer");
    res.setHeader("X-Robots-Tag","noindex, nofollow");
    res.setHeader("Content-Security-Policy","default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    function envoyer(code,donnees){
      if(code>=400)res.setHeader("Connection","close");
      res.writeHead(code,{"Content-Type":"application/json; charset=utf-8"});
      res.end(JSON.stringify(typeof donnees==="string"?{erreur:donnees}:donnees));
    }
    const refus=()=>envoyer(400,"Utilisez uniquement le spécimen PDF fourni pour cet emplacement.");
    const limite=()=>envoyer(429,"Limite de démonstration atteinte. Réessayez dans une minute.");
    try{
      if(!requetes())return limite();
      expirer();
      const chemin=req.url;
      const h=req.headers;
      if(h["transfer-encoding"]||h["content-encoding"]||h["next-action"])return refus();
      const taille=Number(h["content-length"]||0);
      if(!Number.isSafeInteger(taille)||taille<0||taille>65536)return envoyer(413,"Taille non autorisée.");
      const id=h.cookie?.match(/(?:^|; *)epure_demo=([a-f0-9]{64})(?:;|$)/)?.[1];
      let d=sessions.get(id)?.d;
      let clientSeul=sessions.get(id)?.clientSeul??false;
      const cible=()=>d.projet==="nouveau-solo"?2:kit.size;
      const etat=()=>d?{clientSeul,avis:d.avis??null,version:d.version??0,projet:d.projet,journal:d.journal,invitable:!clientSeul&&!d.invite,transmissible:d.pieces.size>d.dernierDepot,statut:d.statut,pieces:[...d.pieces],message:d.message}:null;
      if(req.method==="GET"&&!taille){
        if(chemin==="/api/demo/agence")return envoyer(200,{dossier:d?{statut:d.statut,clientSeul}:null});
        if(chemin==="/api/demo/etat")return envoyer(200,{dossier:etat()});
        const source=/^\/apercu\/([a-z0-9-]+)\/([1-9][0-9]?)$/.exec(chemin);
        if(source){
          const [,ref,page]=source;
          if(!d||!d.pieces.has(ref))return envoyer(403,"Pièce indisponible");
          if(!apercus.has(ref))apercus.set(ref,rendre(routes.get("/kit/"+ref+".pdf")[1]).catch(e=>{console.error("Rendu kit",e.message);apercus.delete(ref);throw e}));
          const images=await apercus.get(ref);
          if(!images[page-1])return envoyer(404,"Page absente");
          res.writeHead(200,{"Content-Type":"image/png","X-Pages":images.length});
          return res.end(images[page-1]);
        }
        const fichier=routes.get(chemin);
        if(!fichier)return envoyer(404,"Hors démonstration.");
        res.writeHead(200,{"Content-Type":fichier[0]});
        return res.end(fichier[1]);
      }
      if(req.method!=="POST"||h["x-epure-demo"]!=="1"||(h["sec-fetch-site"]&&h["sec-fetch-site"]!=="same-origin"))return envoyer(403,"Action indisponible.");
      if(!muter())return limite();
      const attendu=kit.get(chemin);
      if(attendu){
        if(!depot())return limite();
        if(d&&!d.uploads())return limite();
        if(!d||h["content-type"]!=="application/pdf"||taille!==attendu.taille)return refus();
        const hash=createHash("sha256");
        let total=0;
        for await(const bloc of req){
          total+=bloc.length;
          if(total>attendu.taille)return refus();
          hash.update(bloc);
        }
        if(total!==attendu.taille||hash.digest("hex")!==attendu.sha)return refus();
        if(d.fin<=maintenant()||!["Brouillon","Complément demandé"].includes(d.statut))return envoyer(409,"Dossier fermé au dépôt.");
        if(cible()===2&&!attendu.id.startsWith("camille-"))return refus();
        if(d.pieces.has(attendu.id))return envoyer(409,"Ce spécimen est déjà reçu.");
        // Seul l'identifiant de catalogue est retenu, jamais les octets entrants.
        if(!d.pieces.size)d.journal.push({label:"Premières pièces reçues",date:maintenant()});
        d.pieces.add(attendu.id);
        return envoyer(200,{dossier:etat()});
      }
      const action=chemin.split("/").at(-1);
      if(!actions.has(action)||chemin!=="/api/demo/"+action)return envoyer(404,"Hors démonstration.");
      if(taille||h["content-type"])return refus();
      if(action.startsWith("nouveau")||action==="rejoindre"){
        if(sessions.size>=400||!creer())return limite();
        if(action.startsWith("nouveau")){
          d={projet:action,journal:[{label:"Dossier créé",date:maintenant()}],dernierDepot:0,fin:maintenant()+30*minute,statut:"Brouillon",pieces:new Set(),message:false,uploads:quota(16),invite:false};
        }else{
          const code=h["x-invitation"];
          if(d&&d===invitations.get(code))return envoyer(409,"Ouvrez cette invitation dans une autre session.");
          d=invitations.get(code);
          if(!d||d.statut!=="Brouillon")return envoyer(410,"Invitation utilisée ou expirée.");
          invitations.delete(code);
        }
        const cle=jeton();
        clientSeul=action==="rejoindre";
        if(id)sessions.delete(id);
        sessions.set(cle,{d,clientSeul});
        res.setHeader("Set-Cookie","epure_demo="+cle+"; Path=/; HttpOnly; SameSite=Strict; Max-Age=1800"+(process.env.EPURE_COOKIE_SECURE!=="false"?"; Secure":""));
      }else if(!d)return envoyer(409,"Créez un dossier fictif.");
      else if(clientSeul&&!["message","transmettre"].includes(action))return envoyer(403,"Invitation limitée au parcours client.");
      else if(action==="revoir"&&d.statut==="Pré-étude validée"&&d.version<10){
        d.statut="En analyse";
        d.journal.push({label:"Révision ouverte · avis "+d.version+" toujours publié",date:maintenant()});
      }
      else if(d.statut==="Pré-étude validée")return envoyer(409,"Pré-étude terminée.");
      else if(action==="inviter"&&!d.invite&&d.statut==="Brouillon"){
        if(!inviter())return limite();
        const code=jeton();
        d.invite=true;
        d.expiration=Math.min(d.fin,maintenant()+10*minute);
        invitations.set(code,d);
        return envoyer(200,{invitation:code});
      }else if(action==="message")d.message=true;
      else if(action==="transmettre"&&["Brouillon","Complément demandé"].includes(d.statut)&&d.pieces.size>d.dernierDepot){
        d.dernierDepot=d.pieces.size;
        d.statut="Transmis";
      }
      else if(action==="examiner"&&d.statut==="Transmis")d.statut="En analyse";
      else if(action==="demander"&&d.statut==="En analyse"&&d.pieces.size<cible())d.statut="Complément demandé";
      else if(action==="valider"&&d.statut==="En analyse"&&d.pieces.size===cible()){
        const entree=/^(0|[1-9])\.(approfondir|completer|revoir)\.(revenus|charges|budget|apport)\.(mensuel|decembre)\.(0|320|900)$/.exec(h["x-avis"]||"");
        if(!entree||Number(entree[1])!==(d.version||0))return envoyer(409,"Avis incomplet ou déjà publié. Actualisez le dossier.");
        const [, ,choix,motif,base,charges]=entree;
        if(d.avis&&d.avis.choix===choix&&d.avis.motif===motif&&d.avis.base===base&&d.avis.charges===Number(charges))return envoyer(409,"Cet avis est déjà publié.");
        d.version=(d.version||0)+1;
        d.avis={choix,motif,base,charges:Number(charges),date:maintenant()};
        d.statut="Pré-étude validée";
        d.journal.push({label:"Avis "+d.version+" · "+choix+" · "+motif+" · "+base+" · charges "+charges+" €",date:d.avis.date});
      }
      else return envoyer(409,"Action indisponible à cette étape.");
      if(["transmettre","examiner","demander","valider"].includes(action))d.journal.push({label:d.statut,date:maintenant()});
      envoyer(200,{dossier:etat()});
    }catch{if(!res.headersSent)envoyer(400,"Requête refusée.");else res.destroy();}
  });
  serveur.maxConnections=80;
  serveur.on("close",()=>clearInterval(minuterie));
  return serveur;
}
