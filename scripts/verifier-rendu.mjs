import {readFileSync} from "node:fs";
import {once} from "node:events";
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
import {loadImage,createCanvas} from "@napi-rs/canvas";
import {polices,rendre,serveurPublic} from "../demo-publique/serveur.mjs";
import {specimens} from "../demo-publique/specimens.mjs";
assert.match(polices,/standard_fonts\/$/);
assert.ok(!polices.includes("\\"));
assert.ok(readFileSync(polices+"LiberationSans-Regular.ttf").length>1000);
assert.equal(Object.keys(specimens).length,4);
for(const id of Object.keys(specimens)){
 const images=await rendre(readFileSync(new URL("../fixtures/preuve-clic/"+id+".pdf",import.meta.url)));
 assert.ok(images[0].length>1000);
}
// PDF uniquement en mémoire. Les deux pages ont des textes à des hauteurs différentes.
function creer(){
 const flux=y=>{
  const txt="BT /F1 20 Tf 15 "+y+" Td (TEST EPURE) Tj ET\n";
  return "<< /Length "+txt.length+" >>\nstream\n"+txt+"endstream";
 };
 const page=n=>"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 240 240] /Resources << /Font << /F1 5 0 R >> >> /Contents "+n+" 0 R >>";
 const objets=["<< /Type /Catalog /Pages 2 0 R >>","<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] >>",page(6),page(7),"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",flux(190),flux(45)];
 let pdf="%PDF-1.4\n",xref="xref\n0 8\n0000000000 65535 f \n";
 objets.forEach((obj,i)=>{xref+=String(pdf.length).padStart(10,"0")+" 00000 n \n";pdf+=(i+1)+" 0 obj\n"+obj+"\nendobj\n"});
 return Buffer.from(pdf+xref+"trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n"+pdf.length+"\n%%EOF\n");
}
const pages=await rendre(creer());
assert.equal(pages.length,2);
for(const [i,png] of pages.entries()){
 const image=await loadImage(png),ctx=createCanvas(480,480).getContext("2d");
 ctx.drawImage(image,0,0);
 const encre=y=>ctx.getImageData(0,y,480,240).data.filter((v,j)=>j%4===0&&v<150).length;
 assert.ok(encre(i*240)>250);
 assert.equal(encre((1-i)*240),0);
}
console.log("Rendu OK",process.platform,process.arch,process.version,"4 PDF + 2 pages Helvetica");
process.env.EPURE_PUBLIC_DEMO="true";
process.env.EPURE_COOKIE_SECURE="false";
delete process.env.DATABASE_URL;
const srv=serveurPublic();
srv.listen(0,"127.0.0.1");await once(srv,"listening");
let browser;
try{
 browser=await chromium.launch({channel:"chrome"});
 const p=await browser.newPage({baseURL:"http://127.0.0.1:"+srv.address().port});
 p.setDefaultTimeout(12000);
 await p.goto("/");
 await p.getByRole("button",{name:"Créer le dossier fictif"}).click();
 await p.locator(".pied-mobile").getByText("Documents").click();
 await p.locator(".depot-direct > summary").first().click();
 await p.getByRole("button",{name:"Utiliser le spécimen"}).first().click();
 await p.locator(".preuve-recue").waitFor();
 const ouvrir=()=>p.getByText("Voir la page 1").first().click();
 const fermer=()=>p.getByRole("button",{name:"Fermer la pièce"}).click();
 await ouvrir();
 await p.locator('canvas[data-page="1"]').waitFor();
 await fermer();
 // Substitution uniquement dans ce navigateur. Aucune route ajoutée au serveur.
 await p.route("**/apercu/**",route=>route.fulfill({body:pages[Number(route.request().url().split("/").pop())-1],contentType:"image/png",headers:{"X-Pages":"2"}}));
 await ouvrir();
 await p.getByText("Page 1 / 2").waitFor();
 await p.getByRole("button",{name:"Page suivante"}).click();
 await p.locator('canvas[data-page="2"]').waitFor();
 await p.getByRole("button",{name:"Agrandir"}).click();
 await p.getByText("125 %").waitFor();
 await p.getByRole("button",{name:"Page précédente"}).click();
 await p.locator('canvas[data-page="1"]').waitFor();
 await fermer();
 await p.locator(".lecteur-kit").waitFor({state:"detached"});
 console.log("Lecteur OK : source réelle du kit puis 1 → 2 → zoom → 1 → fermeture");
}finally{await browser?.close();srv.close()}
