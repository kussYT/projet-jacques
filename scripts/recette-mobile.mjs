import {chromium} from "@playwright/test";
import {once} from "node:events";
import assert from "node:assert/strict";
import sharp from "sharp";
process.env.EPURE_PUBLIC_DEMO="true";
process.env.EPURE_COOKIE_SECURE="false";
delete process.env.DATABASE_URL;
const browser=await chromium.launch({channel:"chrome"});
const erreurs=[];
try{
for(const phase of ["avant","apres"]){
 const {serveurPublic}=await import((phase==="avant"?"../avant/":"../")+"demo-publique/serveur.mjs");
 const srv=serveurPublic();
 srv.listen(0,"127.0.0.1");
 await once(srv,"listening");
 try{
 for(const width of [390,375,430,1366]){
  const page=await browser.newPage({baseURL:"http://127.0.0.1:"+srv.address().port,viewport:{width,height:width===1366?768:844},hasTouch:width<500,reducedMotion:width===375?"reduce":"no-preference"});
  page.setDefaultTimeout(6000);
  page.on("pageerror",e=>erreurs.push(e.message));
  async function voir(nom,sel){
    await page.locator(sel).first().waitFor();
    await page.evaluate(()=>document.fonts.ready);
    const exces=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    if(exces>1){console.log("largeur",phase,width,nom,exces);if(phase==="apres")erreurs.push(nom+width);}
    const path="comparatif/"+phase+"/"+width+"-"+nom+".png";
    await page.screenshot({path,fullPage:true,animations:"disabled"});
    if(width===390&&phase==="apres"&&["pieces","depot","menu","chat","agence","cabinet","regroupement","preuve"].includes(nom)){
      const thumb=await sharp(await page.screenshot()).resize(246).jpeg({quality:55}).toBuffer();
      console.log("VUE_"+nom+"_"+thumb.toString("base64"));
    }
  }
  await page.goto("/client");
  await voir("accueil",".accueil-kit");
  await page.getByRole("button",{name:"Créer le dossier fictif"}).click();
  await voir("projet",".bien");
  await page.locator(".pied-mobile").getByText("Documents").click();
  await voir("pieces",phase==="avant"?".depot-kit":".depot-direct");
  if(phase==="apres"){
    await page.locator(".depot-direct > summary").first().click();
    await voir("depot",".import-kit");
  }
  await page.locator("[data-action^='kit/']").first().click();
  await page.getByText(/1 sur 4/).waitFor();
  await page.goto("/courtier");
  await voir("dashboard",".bureau");
  if(phase==="apres"&&width<500){
    await page.locator("#menu-epure").press("Enter");
    await voir("menu","#liens-epure");
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#menu-epure").getAttribute("aria-expanded"),"false");
    await page.getByRole("button",{name:"À vérifier (1)"}).click();
    assert.equal(await page.locator(".lignes-epure li").count(),1);
  }
  await page.locator(".lignes-epure button").first().click();
  await voir("dossier",".montants");
  if(width<500){
    await page.locator(".ouvrir-chat").click();
    await voir("chat","#assistant input");
    await page.keyboard.press("Escape");
    await page.locator("#assistant").waitFor({state:"hidden"});
    assert.ok(await page.locator(".ouvrir-chat").evaluate(el=>el===document.activeElement));
  }
  for(const [url,nom,sel] of [["/calculatrices","calcul","main input"],["/calculatrices/regroupement","regroupement","main input"],["/agence","agence","main h1"],["/cabinet","cabinet","main h1"],["/courtier/exemple","preuve","main img"]]){
    await page.goto(url);await voir(nom,sel);
  }
  await page.close();
 }
 }finally{srv.close();}
}
}finally{await browser.close();}
assert.deepEqual(erreurs,[]);
