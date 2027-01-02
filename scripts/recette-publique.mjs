import {chromium} from "@playwright/test";
import {spawn,spawnSync} from "node:child_process";
import {once} from "node:events";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {setTimeout as pause} from "node:timers/promises";
import {serveurPublic} from "../demo-publique/serveur.mjs";
import {specimens} from "../demo-publique/specimens.mjs";
import {createHash} from "node:crypto";

delete process.env.EPURE_PUBLIC_DEMO;
assert.throws(()=>serveurPublic());
process.env.EPURE_PUBLIC_DEMO="true";
process.env.DATABASE_URL="disabled";
assert.throws(()=>serveurPublic());
delete process.env.DATABASE_URL;

for(const env of [{},{EPURE_PUBLIC_DEMO:"true",DATABASE_URL:"disabled"}]){
  const echec=spawnSync(process.execPath,["scripts/demarrer.mjs","--public-only"],{env,timeout:3000});
  assert.equal(echec.status,1);
  assert.match(String(echec.stderr),/requis/);
}
let temps=0;
const temporaire=serveurPublic(()=>temps);
temporaire.listen(0,"127.0.0.1");
await once(temporaire,"listening");
try{
  const prefixe="http://127.0.0.1:"+temporaire.address().port+"/api/demo/";
  const headers={"x-epure-demo":"1"};
  const creation=await fetch(prefixe+"nouveau",{method:"POST",headers});
  assert.match(creation.headers.get("set-cookie"),/; Secure/);
  headers.cookie=creation.headers.get("set-cookie").split(";")[0];
  const invite=()=>fetch(prefixe+"inviter",{method:"POST",headers});
  const initial=await (await invite()).json();
  assert.ok(initial.invitation);
  assert.equal((await invite()).status,409);
  assert.equal((await fetch(prefixe+"rejoindre",{method:"POST",headers:{...headers,"x-invitation":initial.invitation}})).status,409);
  temps=11*60000;
  assert.equal((await fetch(prefixe+"rejoindre",{method:"POST",headers:{"x-epure-demo":"1","x-invitation":initial.invitation}})).status,410);
  assert.equal((await invite()).status,200);
  temps=31*60000;
  assert.deepEqual(await (await fetch(prefixe+"etat",{headers})).json(),{dossier:null});
}finally{temporaire.close();}
const baseURL="http://127.0.0.1:3198";
const proc=spawn(process.execPath,["scripts/demarrer.mjs","--public-only","--port","3198"],{stdio:"inherit",env:{EPURE_PUBLIC_DEMO:"true",EPURE_COOKIE_SECURE:"false",PATH:process.env.PATH}});
let browser;
const id="camille-2025-12";
const file=readFileSync("fixtures/preuve-clic/"+id+".pdf");
const modifie=Buffer.from(file);
modifie[300]^=1;

try{
  let pret=false;
  for(let n=0;n<70;n++){
    if(proc.exitCode!==null)throw Error("Serveur public interrompu");
    try{if((await fetch(baseURL+"/")).ok){pret=true;break;}}catch{}
    await pause(100);
  }
  assert.ok(pret);
  browser=await chromium.launch({channel:"chrome"});
  const courtier=await browser.newPage({baseURL,viewport:{width:1366,height:768}});
  const client=await browser.newPage({baseURL,viewport:{width:390,height:844}});
  const tiers=await browser.newPage({baseURL});
  for(const page of [client,courtier,tiers]){
    page.setDefaultTimeout(6500);
    page.on("pageerror",err=>{throw err;});
  }
  const clic=(page,name)=>page.getByRole("button",{name,exact:true}).click();
  const statut=(page,nom)=>page.locator(".pastille").filter({hasText:nom}).waitFor();
  await courtier.goto("/courtier");
  await clic(courtier,"Créer le dossier fictif");
  await courtier.getByRole("heading",{name:"Bonjour Jacques"}).waitFor();
  await courtier.screenshot({path:"captures/dashboard.png",fullPage:true});
  await courtier.getByRole("link",{name:"Calculatrices",exact:true}).click();
  await courtier.getByLabel(/Revenus mensuels du foyer/).fill("3000");
  await courtier.getByText(/1.050,00/).first().waitFor();
  await courtier.getByRole("link",{name:"Vue d’ensemble"}).click();
  await courtier.getByRole("link",{name:"Ouvrir la pré-étude"}).click();
  await clic(courtier,"Créer une invitation");
  const lien=await courtier.getByLabel(/Invitation à usage unique/).inputValue();
  assert.match(lien,/#invitation=[0-9a-f]{64}$/);
  await client.goto(lien);
  await clic(client,"Ouvrir le dossier fictif");
  await statut(client,"Brouillon");
  assert.equal(await client.locator("textarea,input:not([type=file])").count(),0);
  await tiers.emulateMedia({reducedMotion:"reduce"});
  await tiers.goto(lien);
  await clic(tiers,"Ouvrir le dossier fictif");
  await tiers.getByText(/Invitation utilisée ou expirée/).waitFor();
  const api=client.request;
  const agir=action=>api.post("/api/demo/"+action,{headers:{"x-epure-demo":"1"}});
  for(const action of ["inviter","examiner","valider","demander"])assert.equal((await agir(action)).status(),403);
  const post=(url,data,ct="application/pdf")=>api.post(url,{headers:{"x-epure-demo":"1","content-type":ct},data});
  const lire=async()=> (await (await api.get("/api/demo/etat")).json()).dossier;
  const url="/api/demo/depot/"+id;
  const initial=await lire();
  assert.equal(initial.pieces.length,0);
  for(const [data,ct] of [[modifie,"application/pdf"],[Buffer.alloc(file.length),"application/pdf"],[file,"image/jpeg"],[file,"multipart/form-data"],[Buffer.alloc(65537),"application/pdf"]]){
    const rep=await post(url,data,ct);
    assert.ok([400,413].includes(rep.status()));
  }
  assert.equal((await post("/api/demo/depot/jordan-2026-01",file)).status(),400);
  for(const path of ["/api/demo/message","/api/demo/nouveau","/api/demo/inviter","/api/demo/transmettre","/api/demo/valider","/api/demo/note","/courtier","/client","/api/ocr","/api/export","/api/chat"]){
    const rep=await post(path,Buffer.from('{"nom":"test-interdit"}'),"application/json");
    assert.ok([400,404].includes(rep.status()));
  }
  for(const path of ["/","/client","/courtier","/api/demo/nouveau"]){
    assert.equal((await api.post(path,{headers:{"next-action":"test"}})).status(),400);
  }
  for(const path of ["/api/health","/document-analyse/test","/api/demo/etat?nom=test","/kit/inconnu.pdf","/cabinet/prive","/agence/prive","/client/suivi/test","/_next/static/test.js"]){
    assert.equal((await api.get(path)).status(),404);
  }
  assert.deepEqual(await lire(),initial);
  assert.equal((await (await tiers.request.get("/api/demo/etat")).json()).dossier,null);
  console.log("Refus fichiers, contenu libre, actions privées, invitation consommée et isolation OK");
  await client.getByText("Suivi de mon dossier").waitFor();
  assert.ok(await client.locator(".mobile-client li").count()>=2);
  await client.screenshot({path:"captures/suivi.png",fullPage:true});
  await client.locator(".pied-mobile").getByText("Documents").click();
  const saisir=client.locator('[data-piece="'+id+'"]');
  await client.locator(".depot-direct:not(.recu-kit) > summary").first().click();
  await saisir.setInputFiles({name:"copie.pdf",mimeType:"application/pdf",buffer:modifie});
  await client.locator("#erreur").filter({hasText:/spécimen/}).waitFor();
  assert.deepEqual(await lire(),initial);
  await saisir.setInputFiles({name:"sans-identite.pdf",mimeType:"application/pdf",buffer:file});
  await client.getByText(/1 sur 4/).waitFor();
  await clic(client,"Transmettre au courtier");
  await statut(client,"Transmis");
  await clic(courtier,"Actualiser");
  await clic(courtier,"Commencer la vérification");
  await clic(courtier,"Demander les pièces manquantes");
  await statut(courtier,"Complément demandé");
  await clic(client,"Actualiser");
  await statut(client,"Complément demandé");
  assert.equal((await agir("transmettre")).status(),409);
  for(let n=2;n<=4;n++){
    await client.locator(".depot-direct:not(.recu-kit) > summary").first().click();
    await client.getByRole("button",{name:"Utiliser le spécimen"}).first().click();
    await client.getByText(new RegExp(n+" sur 4")).waitFor();
  }
  await clic(client,"Transmettre au courtier");
  await statut(client,"Transmis");
  await clic(courtier,"Actualiser");
  await clic(courtier,"Commencer la vérification");
  await statut(courtier,"En analyse");
  const demander=async texte=>{
    const champ=courtier.locator("#assistant input");
    await champ.fill(texte);
    await champ.press("Enter");
    await courtier.waitForFunction(()=>document.querySelector("#assistant input")?.value==="");
  };
  const fil=courtier.locator(".conversation");
  for(let i=0;i<8;i++)await demander("Quels revenus en janvier ?");
  await fil.getByText(/2 430,00/).waitFor();
  assert.match(await fil.textContent(),/2 200,00/);
  assert.equal(await fil.locator("article").count(),1);
  assert.match(await fil.locator("a").first().getAttribute("href"),/2026-01.pdf#page=1/);
  await courtier.setViewportSize({width:390,height:844});
  await clic(courtier,"Assistant dossier");
  await demander("Quelles pièces manquent ?");
  await demander("Quels revenus en janvier ?");
  assert.equal(await fil.locator("article").count(),2);
  await courtier.screenshot({path:"captures/assistant-mobile.png"});
  await clic(courtier,"Fermer");
  await courtier.setViewportSize({width:1366,height:768});
  await courtier.screenshot({path:"captures/courtier.png",animations:"disabled",fullPage:true});
  await client.screenshot({path:"captures/client.png",animations:"disabled",fullPage:true});
  await courtier.getByText("Préparer l’avis").click();
  await courtier.getByLabel(/Net mensuel retenu/).selectOption("mensuel");
  await courtier.getByLabel(/Crédits mensuels simulés/).selectOption("320");
  await courtier.getByLabel("Avis du courtier").selectOption("completer");
  await courtier.getByLabel("Motif de l’avis").selectOption("charges");
  await courtier.locator(".accord-kit input").check();
  await clic(courtier,"Valider la pré-étude");
  await statut(courtier,"Pré-étude validée");
  await clic(client,"Actualiser");
  await statut(client,"Pré-étude validée");
  assert.deepEqual((await lire()).journal.map(e=>e.label),["Dossier créé","Premières pièces reçues","Transmis","En analyse","Complément demandé","Transmis","En analyse","Avis 1 · completer · charges · mensuel · charges 320 €","Pré-étude validée"]);
  assert.equal((await post(url,file)).status(),409);
  assert.equal((await agir("message")).status(),409);
  for(const p of [client,courtier]){
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.equal(await p.evaluate(()=>localStorage.length+sessionStorage.length),0);
  }
  let depotLimite=false;
  for(let i=0;i<17;i++){
    const statut=(await post(url,modifie)).status();
    if(statut===429){depotLimite=true;break;}
    assert.equal(statut,400);
  }
  assert.ok(depotLimite);
  await tiers.goto("/client");
  await tiers.getByLabel("Choisir un projet fictif").selectOption("nouveau-ancien");
  await clic(tiers,"Créer le dossier fictif");
  await tiers.locator(".bien strong").filter({hasText:/170.000/}).waitFor();
  await statut(tiers,"Brouillon");
  await tiers.locator(".outils-kit summary").click();
  await tiers.getByText("Passer côté courtier").click();
  await tiers.getByRole("link",{name:"Ouvrir la pré-étude"}).click();
  await tiers.locator("#assistant input").waitFor();
  await tiers.getByText("0 sur 4",{exact:false}).waitFor();
  await tiers.keyboard.press("Tab");
  assert.equal(await tiers.evaluate(()=>document.activeElement.matches(":focus-visible")),true);
  assert.equal(await tiers.locator("#espace").evaluate(el=>getComputedStyle(el).animationName),"none");
  const recommencer=async page=>{
    page.once("dialog",d=>d.accept());
    await page.locator(".outils-kit summary").click();
    await clic(page,"Nouveau test client");
    await page.waitForURL(url=>url.pathname==="/client"&&!url.hash);
    await statut(page,"Brouillon");
    await page.locator(".pied-mobile").getByText("Documents").click();
    await page.getByText(/0 sur 4/).waitFor();
  };
  await recommencer(client);
  assert.equal((await lire()).clientSeul,false);
  await clic(courtier,"Actualiser");
  await statut(courtier,"Pré-étude validée");
  assert.equal((await (await courtier.request.get("/api/demo/etat")).json()).dossier.statut,"Pré-étude validée");
  await recommencer(courtier);
  await courtier.goto("/courtier?dossier=demo");
  await clic(courtier,"Créer une invitation");
  const autre=await courtier.locator("#lien").inputValue();
  assert.notEqual(autre,lien);
  await client.goto(autre);
  await clic(client,"Ouvrir le dossier fictif");
  await statut(client,"Brouillon");
  assert.equal((await lire()).clientSeul,true);
  await client.locator(".pied-mobile").getByText("Documents").click();
  await client.locator(".depot-direct:not(.recu-kit) > summary").first().click();
  await client.locator("[data-action^='kit/']").first().click();
  await client.getByText(/1 sur 4/).waitFor();
  await tiers.goto(autre);
  await clic(tiers,"Ouvrir le dossier fictif");
  await tiers.getByText(/Invitation utilisée ou expirée/).waitFor();
  await tiers.locator(".pied-mobile").getByText("Documents").click();
  await tiers.getByText(/0 sur 4/).waitFor();
  const agence=await (await tiers.request.get("/api/demo/agence")).json();
  assert.deepEqual(Object.keys(agence.dossier).sort(),["clientSeul","statut"]);
  for(const [url,sel] of [["/calculatrices","input"],["/calculatrices/regroupement","input"],["/courtier/exemple","img"],["/agence","h1"],["/cabinet#agenda","h1"]]){
    await tiers.goto(url);
    await tiers.locator("main "+sel).first().waitFor();
    if(url==="/agence")assert.equal(await tiers.locator('a[href^="/kit/"]').count(),0);
    await tiers.screenshot({path:"captures/"+url.slice(1).replaceAll("/","-")+".png",fullPage:true});
  }
  console.log("Reprise mobile, session isolée, nouvelle invitation unique et huit clics OK");
  let termine=false;
  for(let i=0;i<35;i++){
    const rep=await tiers.request.post("/api/demo/nouveau",{headers:{"x-epure-demo":"1"}});
    if(rep.status()===429){termine=true;break;}
    assert.equal(rep.status(),200);
  }
  assert.ok(termine);
  console.log("Parcours public client et courtier, preuves, complément, validation, largeurs et limite de création OK");
}finally{
  proc.kill();
  if(proc.exitCode===null&&proc.signalCode===null)await once(proc,"exit");
  await browser?.close();
}
