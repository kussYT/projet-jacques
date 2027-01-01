import {chromium,webkit} from "@playwright/test";
import {once} from "node:events";
import {mkdirSync} from "node:fs";
import assert from "node:assert/strict";
process.env.EPURE_PUBLIC_DEMO="true";
process.env.EPURE_COOKIE_SECURE="false";
delete process.env.DATABASE_URL;
for(const engine of [chromium,webkit]){
 const navigateur=await engine.launch(engine===chromium?{channel:"chrome"}:{});
 try{
 for(const width of engine===webkit?[390]:[390,375,430,1366]){
 for(const phase of ["avant","apres"]){
  const {serveurPublic}=await import((phase==="avant"?"../avant/":"../")+"demo-publique/serveur.mjs");
  const srv=serveurPublic();
  srv.listen(0,"127.0.0.1");
  await once(srv,"listening");
  const dir="comparatif/"+phase+"/"+engine.name()+width;
  mkdirSync(dir,{recursive:true});
  const viewport={width,height:width>500?768:844};
  const ctx=await navigateur.newContext({viewport,hasTouch:width<500,baseURL:"http://127.0.0.1:"+srv.address().port,recordVideo:{dir,size:viewport}});
  try{
   await ctx.tracing.start({screenshots:true,snapshots:true});
   const p=await ctx.newPage();
   p.setDefaultTimeout(8000);
   if(engine===chromium)await (await ctx.newCDPSession(p)).send("Emulation.setCPUThrottlingRate",{rate:4});
   let docs=0,stats=[];
   p.on("request",r=>{if(r.resourceType()==="document")docs++});
   await p.exposeFunction("mesure",s=>stats.push(s));
   await p.addInitScript(()=>{
    let prev=0;
    const tick=t=>{if(prev&&t-prev>33.5)window.mesure("intervalle");prev=t;requestAnimationFrame(tick)};
    requestAnimationFrame(tick);
    if(PerformanceObserver.supportedEntryTypes.includes("longtask"))new PerformanceObserver(l=>l.getEntries().forEach(()=>window.mesure("long"))).observe({type:"longtask"});
   });
   await p.goto("/client");
   const titre=()=>p.locator("h1").first().evaluate(e=>e.getBoundingClientRect().top);
   await p.locator(".accueil-kit").waitFor();
   await p.waitForTimeout(400);
   let saut=0;
   if(width<500){
    const top=await titre();
    await p.click("#menu-epure");await p.waitForTimeout(400);
    saut=Math.round(await titre()-top);
    await p.click("#menu-epure");await p.waitForTimeout(350);
   }
   const t=Date.now();
   await p.locator(".accueil-kit a").click();
   await p.locator("main input").first().waitFor();
   const ms=Date.now()-t;
   await p.waitForTimeout(400);
   await p.goBack();
   await p.locator(".accueil-kit").waitFor();
   await p.getByRole("button",{name:"Créer le dossier fictif"}).click();
   await p.locator(".bien").waitFor();
   await p.locator(".pied-mobile").getByText("Documents").click();
   await p.locator(".depot-direct summary").first().click();
   await p.waitForTimeout(350);
   const y=()=>p.locator(".depot-direct summary").first().evaluate(e=>e.getBoundingClientRect().top);
   const start=await y();
   await p.locator("[data-action^='kit/']").first().click();
   await p.getByText(/1 sur 4/).waitFor();
   await p.waitForTimeout(600);
   console.log("MESURE",engine.name(),phase,width,JSON.stringify({saut,docs,ms,deplacement:Math.round(await y()-start),long:stats.filter(v=>v==="long").length,intervalles:stats.filter(v=>v==="intervalle").length}));
   if(phase==="apres"){
     assert.equal(saut,0);
     assert.equal(docs,1);
     await p.locator(".recu-kit[open] .preuve-recue").waitFor();
     await p.locator(".pied-mobile a").first().click();
     await p.locator(".pied-mobile a").last().click();
     await p.locator('.pied-mobile a[href="#messages"][aria-current]').waitFor();
   }
  }finally{await ctx.tracing.stop({path:dir+"/trace.zip"});await ctx.close();srv.close()}
 }
 }
 }finally{await navigateur.close()}
}