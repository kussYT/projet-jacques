import {chromium,webkit} from "@playwright/test";
import {serveurPublic} from "../demo-publique/serveur.mjs";
import {once} from "node:events";
import assert from "node:assert/strict";
import sharp from "sharp";
process.env.EPURE_PUBLIC_DEMO="true";
process.env.EPURE_COOKIE_SECURE="false";
delete process.env.DATABASE_URL;
let horloge=Date.now();
const srv=serveurPublic(()=>horloge);
srv.listen(0,"127.0.0.1");
await once(srv,"listening");
const baseURL="http://127.0.0.1:"+srv.address().port;
const clic=(page,name)=>page.getByRole("button",{name,exact:true}).click();
async function vue(p,id){
 const img=await p.screenshot({path:"comparatif/dossier/"+id+".png"});
 console.log("IMAGE_"+id+"_"+(await sharp(img).resize(id.includes("390")?225:520).jpeg({quality:52}).toBuffer()).toString("base64"));
}
try{
for(const moteur of (process.argv.includes("--chrome")?[chromium]:[webkit])){
 const browser=await moteur.launch(moteur===chromium?{channel:"chrome"}:{});
 try{
 for(const width of [390,1366]){
  const options={baseURL,viewport:{width,height:width===390?844:768},hasTouch:width===390};
  const b=await browser.newPage(options),c=await browser.newPage(options);
  for(const p of [b,c])p.setDefaultTimeout(6000);
  b.on("console",m=>{if(m.type()==="error")console.log("Console",m.text().slice(0,200))});
  b.on("response",r=>{if(r.url().includes("/apercu/"))r.body().then(bytes=>console.log("APERCU",r.status(),bytes.length,bytes.subarray(0,24).toString("hex"))).catch(e=>console.log("interrompu",e.message))});
  b.on("pageerror",e=>console.log("Erreur UI",e.message));
  const suffix=moteur.name()+width;
  await b.goto("/");
  await clic(b,"Créer le dossier fictif");
  await b.locator(".bien").waitFor();
  await b.locator(".outils-kit summary").click();
  await b.getByText("Passer côté courtier").click();
  await b.getByText("Ouvrir la pré-étude",{exact:true}).click();
  await clic(b,"Créer une invitation");
  await c.goto(await b.locator("#lien").inputValue());
  await clic(c,"Ouvrir le dossier fictif");
  await c.locator(".pied-mobile").getByText("Documents").click();
  async function fournir(i=1){
   const carte=c.locator(".depot-direct:not(.recu-kit)").first();
   await carte.locator(":scope > summary").click();
   const input=carte.locator("input[type=file]");
   const id=await input.getAttribute("data-piece");
   await input.scrollIntoViewIfNeeded();await c.waitForTimeout(360);if(i===1)await vue(c,"avant"+suffix);
   if(i===1){const mauvais=c.waitForEvent("filechooser");await input.click();await (await mauvais).setFiles("fixtures/preuve-clic/jordan-2026-01.pdf");await c.locator(".etat-import").filter({hasText:/spécimen/}).waitFor();assert.equal(await c.locator(".recu-kit").count(),0);}
   const choix=c.waitForEvent("filechooser");
   await input.click();
   await (await choix).setFiles("fixtures/preuve-clic/"+id+".pdf");
   await c.locator(".recu-kit").nth(i-1).waitFor();
  }
  await fournir();
  await clic(c,"Transmettre au courtier");
  await c.locator(".pastille").filter({hasText:"Transmis"}).waitFor();
  await b.bringToFront();
  await b.locator(".pastille").filter({hasText:"Transmis"}).waitFor({timeout:12000});
  await b.getByText(/1 sur 4/).first().waitFor();
  console.log("J1 "+suffix+" OK");
  await b.locator(".parcours-pro").getByText("Pièces",{exact:true}).click();
  await b.getByText("Voir la page 1").first().click();
  await b.locator('canvas[data-page="1"]').waitFor({timeout:10000}).catch(async e=>{await vue(b,"echec"+suffix);throw e});
  await clic(b,"Agrandir");
  await b.getByText("125 %").waitFor();
  await vue(b,"preuve"+suffix);
  await clic(b,"Fermer la pièce");
  assert.equal(b.context().pages().length,1);
  console.log("J2 "+suffix+" OK");
  for(const [tab,cible] of [["Finances","#revenus"],["Projet",".bloc-kit"],["Échanges","#journal"],["Avis",".avis-kit"],["Synthèse","#synthese"]]){
    await b.locator(".parcours-pro").getByText(tab,{exact:true}).click();
    await b.locator(cible).first().waitFor();
    assert.equal(await b.locator("#documents").count(),0);
  }
  await clic(b,"Commencer la vérification");
  await clic(b,"Demander les pièces manquantes");
  await c.bringToFront();
  await c.locator(".pastille").filter({hasText:"Complément demandé"}).waitFor({timeout:12000});
  for(let i=2;i<=4;i++){
    await fournir(i);
    await c.getByText(i+" sur 4").first().waitFor();
  }
  await clic(c,"Transmettre au courtier");
  await b.bringToFront();
  await b.locator(".pastille").filter({hasText:"Transmis"}).waitFor({timeout:12000});
  await clic(b,"Commencer la vérification");
  await b.getByText("Préparer l’avis").click();
  const valider=b.getByRole("button",{name:"Valider la pré-étude"});
  assert.ok(await valider.isDisabled());
  await b.getByLabel(/Net mensuel retenu/).selectOption("decembre");
  await b.getByLabel(/Crédits mensuels simulés/).selectOption("320");
  await b.locator(".resultat-kit").filter({hasText:"1 297"}).waitFor();
  await b.getByLabel(/Net mensuel retenu/).selectOption("mensuel");
  await b.locator(".resultat-kit").filter({hasText:"1 300,5"}).waitFor();
  await b.locator(".source-kit").nth(1).click();
  await b.locator("canvas[data-page]").waitFor();
  await b.locator(".lecteur-kit header").filter({hasText:"Janvier 2026"}).waitFor();
  await clic(b,"Fermer la pièce");
  await b.getByLabel("Avis du courtier").selectOption("approfondir");
  await b.locator(".accord-kit input").check();
  assert.ok(await valider.isDisabled());
  await b.getByLabel("Motif de l’avis").selectOption("apport");
  assert.equal(await b.locator(".accord-kit input").isChecked(),false);
  await b.locator(".accord-kit input").check();
  assert.equal(await c.locator(".reponse-kit").count(),0);
  await valider.scrollIntoViewIfNeeded();await vue(b,"avis"+suffix);
  await valider.click();
  await b.locator(".reponse-kit").waitFor();
  await c.bringToFront();
  await c.locator(".reponse-kit").filter({hasText:"Favorable à approfondir"}).waitFor({timeout:12000});
  await c.reload();
  await c.locator(".reponse-kit").filter({hasText:"disponibilité de l’apport"}).waitFor();
  await vue(c,"reponse"+suffix);
  await b.bringToFront();
  await clic(b,"Réviser l’avis");
  await b.getByLabel("Motif de l’avis").selectOption("budget");
  await b.getByLabel("Avis du courtier").selectOption("revoir");
  assert.equal(await b.getByLabel("Motif de l’avis").inputValue(),"budget");
  await b.locator(".accord-kit input").check();
  await valider.click();
  await c.bringToFront();
  await c.locator(".reponse-kit").filter({hasText:"Non favorable en l’état"}).waitFor({timeout:12000});
  await c.locator(".reponse-kit").filter({hasText:"les frais et l’assurance"}).waitFor();
  await b.bringToFront();
  await b.locator(".outils-kit summary").click();
  b.once("dialog",dialog=>dialog.accept());
  await clic(b,"Nouveau test client");
  await b.waitForURL(url=>url.pathname==="/client"&&!url.hash);
  await b.locator(".pastille").filter({hasText:"Brouillon"}).waitFor();
  await b.locator(".pied-mobile").getByText("Documents").click();
  await b.getByText("0 sur 4").first().waitFor();
  const solo=await browser.newPage(options);
  solo.setDefaultTimeout(7000);
  await solo.goto("/");
  await solo.locator(".accueil-kit select").selectOption("nouveau-solo");
  await clic(solo,"Créer le dossier fictif");
  await solo.locator(".pied-mobile").getByText("Documents").click();
  await solo.getByText("0 sur 2").first().waitFor();
  await solo.close();
  assert.equal(await b.locator(".reponse-kit").count(),0);
  await b.locator(".outils-kit summary").click();
  await b.getByText("Passer côté courtier").click();
  await b.getByText("Ouvrir la pré-étude",{exact:true}).click();
  await clic(b,"Créer une invitation");
  const expire=await b.locator("#lien").inputValue();
  horloge+=11*60000;
  const tiers=await browser.newPage(options);
  await tiers.goto(expire);
  await clic(tiers,"Ouvrir le dossier fictif");
  await tiers.getByText(/Invitation utilisée ou expirée/).waitFor({timeout:6000});
  await tiers.close();
  console.log("J4 "+suffix+" OK");
  await c.close();await b.close();
 }
 }finally{await browser.close()}
}
}finally{srv.close()}