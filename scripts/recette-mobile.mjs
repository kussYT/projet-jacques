import {chromium} from "@playwright/test";
import {once} from "node:events";
import assert from "node:assert/strict";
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
  }
  const apres=phase==="apres";
  async function instant(nom){
    await page.screenshot({path:"comparatif/apres/"+width+"-"+nom+".png"});
  }
  if(apres&&width===390){
    let ouvrir;
    const attente=new Promise(r=>{ouvrir=r});
    await page.route("**/api/demo/etat",async route=>{await attente;await route.continue()},{times:1});
    await page.goto("/client",{waitUntil:"domcontentloaded"});
    await page.waitForTimeout(380);
    await instant("attente");
    ouvrir();
    await page.locator(".accueil-kit").waitFor();
    await instant("entree");
    await page.waitForTimeout(300);
    await instant("stable");
  }else await page.goto("/client");
  if(apres)assert.equal(await page.locator(".avis-demo").count(),0);
  await voir("accueil",".accueil-kit");
  await page.getByRole("button",{name:"Créer le dossier fictif"}).click();
  await voir("projet",".bien");
  await page.locator(".pied-mobile").getByText("Documents").click();
  await voir("pieces",phase==="avant"?".depot-kit":".depot-direct");
  if(phase==="apres"){
    await page.locator(".depot-direct > summary").first().click();
    await voir("depot",".import-kit");
  }
  const depot=page.locator("[data-action^='kit/']").first();
  if(apres&&width===390){
    let count=0,fin;
    const pause=new Promise(r=>{fin=r});
    await page.route("**/api/demo/depot/*",async route=>{
      count++;
      if(count===1)return route.fulfill({status:400,json:{erreur:"Échec simulé"}});
      await pause;
      await route.continue();
    });
    await depot.click();
    await page.getByText("↻ Réessayer").waitFor();
    await depot.evaluate(el=>{el.click();el.click()});
    await page.locator("[data-etat=actif]").waitFor();
    await page.waitForTimeout(200);
    await instant("depotactif");
    fin();
    await page.getByText(/1 sur 4/).waitFor();
    assert.equal(count,2);
  }else await depot.click();
  await page.getByText(/1 sur 4/).waitFor();
  if(apres){
    await page.getByText("✓  Spécimen ajouté",{exact:true}).waitFor();
    if(width===390)await instant("succes");
  }
  await page.goto("/courtier");
  await voir("dashboard",".bureau");
  if(phase==="apres"&&width<500){
    await page.locator("#menu-epure").press("Enter");
    if(width===390)await instant("navigation");
    await voir("menu","#liens-epure");
    if(width===375)assert.equal(await page.locator("#menu-epure path").first().evaluate(el=>getComputedStyle(el).transitionDuration),"0s");
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#menu-epure").getAttribute("aria-expanded"),"false");
    await page.getByRole("button",{name:"À vérifier (1)"}).click();
    assert.equal(await page.locator(".lignes-epure li").count(),1);
  }
  await page.locator(".lignes-epure button").first().click();
  await voir("dossier",".montants");
  if(apres&&width===1366){
    await instant("synthese");
    assert.equal(await page.locator(".parcours-pro a").evaluateAll(items=>new Set(items.map(el=>el.offsetTop)).size),1);
    assert.ok(await page.locator(".montants strong").evaluateAll(nodes=>nodes.length===4&&nodes.every(n=>n.offsetHeight<parseFloat(getComputedStyle(n).lineHeight)*1.5&&n.getBoundingClientRect().right<=n.closest("div").getBoundingClientRect().right)));
  }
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
