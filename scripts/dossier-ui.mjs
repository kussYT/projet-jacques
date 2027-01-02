import {chromium,webkit} from "@playwright/test";
import {serveurPublic} from "../demo-publique/serveur.mjs";
import {once} from "node:events";
import assert from "node:assert/strict";
import sharp from "sharp";
process.env.EPURE_PUBLIC_DEMO="true";
process.env.EPURE_COOKIE_SECURE="false";
delete process.env.DATABASE_URL;
const srv=serveurPublic();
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
  async function fournir(){
   const carte=c.locator(".depot-direct:not(.recu-kit)").first();
   await carte.locator(":scope > summary").click();
   const input=carte.locator("input[type=file]");
   const id=await input.getAttribute("data-piece");
   await input.scrollIntoViewIfNeeded();await c.waitForTimeout(360);await vue(c,"avant"+suffix);
   const choix=c.waitForEvent("filechooser");
   await input.click();
   await (await choix).setFiles("fixtures/preuve-clic/"+id+".pdf");
   await c.locator(".recu-kit").first().waitFor();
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
  await c.close();await b.close();
 }
 }finally{await browser.close()}
}
}finally{srv.close()}