import { test, expect } from "@playwright/test";

test("A · CDI, mensualité sans taux, reprise du bulletin et suivi privé", async ({ page, request }) => {
  await page.goto("/client");
  await page.locator('[name="situation"]').selectOption("cdi");
  await page.locator('[name="debutCDI"]').fill("2020-01-01");
  await expect(page.locator('[name="taux"]')).toHaveValue("");
  await expect(page.getByText(/Mensualité disponible indicative/)).toContainText("840");
  const bulletins = page.locator('input[name^="bulletin_"]');
  expect(await bulletins.count()).toBeGreaterThanOrEqual(3);
  await bulletins.first().setInputFiles("fixtures/preuve-clic/camille-2025-12.pdf");
  await page.locator('.etapes a[href="#envoi"]').click();
  await page.locator('[name="confirmation"]').check();
  await page.locator("button.submit").click();
  await page.waitForURL("**/client/suivi/*", { timeout: 10000 });
  await expect(page.getByRole("heading",{name:"Suivi de mon dossier",exact:true})).toBeVisible();
  await page.locator(".pied-mobile").getByText("Documents").click();
  await expect(page.locator(".mobile-client h1")).toHaveText("Mes justificatifs");
  await expect(page.locator('input[capture=environment]')).toHaveCount(1);
  await page.locator(".pied-mobile").getByText("Messages").click();
  await page.locator('.mobile-client textarea').fill("Test fictif de suivi");
  await page.locator(".mobile-client form button").click();
  await expect(page.locator(".mobile-client h1")).toHaveText("Messages");
  await expect(page.locator(".mobile-client section")).toContainText("Test fictif de suivi");
  await expect(page).toHaveURL(/#messages$/);
  await page.locator(".details-mobile").click();
  await expect(page.getByTestId("suivi-justificatifs")).toBeVisible();
  expect((await request.get(page.url())).status()).toBe(404);
  await page.locator(".lot-form button").click();
  await expect(page.locator(".lot-form [aria-live]")).toContainText("Analyse terminée");
});

test("B et C · relecture et crédits distincts sur ordinateur", async ({page, request}) => {
  test.setTimeout(60000);
  await page.setViewportSize({width:1440,height:960});
  const {RECETTE_AB: ab, RECETTE_C: c, RECETTE_FICHIER: fichier} = process.env;
  if (!ab || !c || !fichier) throw new Error("Préparer les trois fixtures");
  expect((await request.get("/document-analyse/" + fichier)).status()).toBe(403);
  await page.goto("/demo-acteur");
  await page.locator("form").filter({hasText:"Courtier · Cabinet fictif Nord"}).locator("button").click();
  await page.waitForURL("**/courtier*");
  await page.goto("/courtier?dossier=" + c);
  await expect(page.getByText(/tableau manquant/i).first()).toBeVisible();
  await expect(page.getByText(/tableau reçu/i).first()).toBeVisible();
  const demandes = page.locator("ul.reception li").filter({hasText:"tableau_amortissement"});
  await expect(demandes).toHaveCount(1);
  await expect(demandes).toContainText(["P-BETA-8842"]);
  await expect(demandes).toContainText(["ouverte"]);
  const aideC=page.locator(".assistant");
  for(const [question,attendu] of [["Quels crédits ?","P-ALPHA-8841"],["Quelles pièces manquent ?","P-BETA-8842"],["Quelles anomalies ?","parcelle illisible"]]){
    await aideC.locator("input").fill(question);
    await aideC.locator("button[type=submit]").click();
    await expect(aideC).toContainText(attendu);
  }
  const poser=async(q:string)=>{
    const n=await aideC.locator("article").count();
    await aideC.locator("input").fill(q);
    await aideC.locator("input").press("Enter");
    await expect(aideC.locator("article")).toHaveCount(n+1);
    return aideC.locator("article").last();
  };
  await expect(await poser("Quelles commissions ?")).toContainText(/8,50/);
  const taille=await aideC.locator("article").count();
  await aideC.locator("input").fill("Quelles commissions ?");
  await aideC.locator("input").press("Enter");
  await expect(aideC.locator("input")).toHaveValue("");
  await expect(aideC.locator("article")).toHaveCount(taille);
  await poser("Quels crédits ?");
  await expect(await poser("D’où vient cette mensualité ?")).toContainText("Précisez");
  const beta=await poser("Beta");
  await expect(beta).toContainText("P-BETA-8842");
  await expect(beta).not.toContainText("ALPHA");
  for(const question of ["Quelle source ?", "D’où vient cette mensualité ?"]){
    const suivi=await poser(question);
    await expect(suivi).toContainText("P-BETA-8842");
    await expect(suivi).not.toContainText("ALPHA");
    await expect(suivi).toContainText("Recherche locale");
  }
  await aideC.locator("input").blur();
  await page.setViewportSize({width:390,height:844});
  await page.locator(".ouvrir-chat").click();
  await expect(aideC.locator("input")).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(aideC.locator(".fermer-chat")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(aideC.locator("button[type=submit]")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator(".ouvrir-chat")).toBeFocused();
  await expect(aideC).toBeHidden();
  await page.setViewportSize({width:1440,height:960});
  await page.goto("/courtier?dossier=" + ab);
  await expect(aideC.locator("article")).toHaveCount(0);
  await page.locator('a[href*="preuve=' + fichier + '"][href*="focus="]').first().click();
  const preuve = page.locator(".preuve-panneau");
  await expect(preuve).toContainText("Jordan Leroy");
  await expect(preuve).toContainText("2026-01");
  await expect(preuve).toContainText("page 1");
  await expect.poll(() => preuve.locator("img.preuve-media").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await preuve.getByRole("button",{name:"Corriger",exact:true}).click();
  await preuve.locator('[name="montant"]').fill(test.info().project.name === "mobile-iphone" ? "2201" : "2202");
  await preuve.locator('[value="corriger"]').click();
  await expect(preuve).toContainText(test.info().project.name === "mobile-iphone" ? /2.?201/ : /2.?202/);
  await expect(page.locator(".synthese").getByText(/Revenus partiellement vérifiés/)).toBeVisible();
  await page.reload();
  await expect(preuve.locator('[name="montant"]')).toHaveValue(test.info().project.name === "mobile-iphone" ? /2.?201/ : /2.?202/);
  await expect(page.getByTestId("base-foyer")).toContainText(test.info().project.name === "mobile-iphone" ? /4.?631/ : /4.?632/);
  const assistant = page.locator(".assistant");
  async function demander(question:string) {
    await assistant.locator("input").fill(question);
    await assistant.locator("button[type=submit]").click();
    await expect(assistant.locator("input")).toBeEnabled();
  }
  await demander("Quels revenus mensuels retenus pour le foyer ?");
  await expect(assistant.locator("article").last()).toContainText(test.info().project.name==="mobile-iphone"?/4.?631/:/4.?632/);
  await demander("Et Jordan ?");
  await expect(assistant.locator("article").last()).toContainText("Jordan");
  await demander("Quelle source ?");
  await expect(assistant.locator("article").last().locator('a[href*="preuve='+fichier+'"]')).toHaveCount(1);
  await assistant.locator("input").fill("Question en cours");
  await expect(assistant.locator("article").last().locator("a").first()).toBeVisible();
  await demander("Quels sont les salaires ?");
  const source = assistant.locator('a[href*="preuve=' + fichier + '"]').filter({hasText:"2026-01"}).first();
  await expect(source).toContainText(test.info().project.name === "mobile-iphone" ? /Relecture courtier 2.?201/ : /Relecture courtier 2.?202/);
  await expect(source).toHaveAttribute("href", /page=1/);
  if (process.env.RECETTE_IA === "1") await expect(assistant).toContainText("Classement par IA locale");
  await demander("Quelles pièces manquent ?");
  await expect(assistant).toContainText("Pièces manquantes");
  await demander("Faut-il accepter le crédit ?");
  await expect(assistant).toContainText("La décision de financement");
  await expect(assistant.locator("article").last().locator("a")).toHaveCount(0);
  await source.click();
  await expect(page.locator(".preuve-media").first()).toHaveAttribute("src",new RegExp(fichier+"\\?apercu=1"));
});

test("B · suivi séparé, agent public sans date, plusieurs comptes et photo floue", async ({ page }) => {
  await page.goto("/client");
  await page.locator('[name="coemprunteur"]').check();
  await page.locator('[name="situationCoemprunteur"]').selectOption("public");
  await page.locator('[name="nbEmp"]').fill("2");
  await page.locator('[name="compteJoint"]').check();
  await page.locator('[name="identite_recto"]').setInputFiles("fixtures/demo-documentaire/flou.jpg");
  await page.locator('.etapes a[href="#envoi"]').click();
  await page.locator('[name="confirmation"]').check();
  await page.locator("button.submit").click();
  await page.waitForURL("**/client/suivi/*");
  await page.reload();
  await expect(page.locator('[data-groupe$="_avis"]')).toHaveCount(2);
  await expect(page.locator('[data-groupe^="compte_"]')).toHaveCount(4);
  await expect(page.locator(".alerte-lisibilite").first()).toContainText("floue");
  await expect(page.getByText("À renvoyer", { exact: true })).toHaveCount(0);
});

test("Spécimen de contrôle · deux colonnes et validation locale",async({page})=>{
  await page.setViewportSize({width:1586,height:992});
  await page.goto("/demo-acteur");
  await page.locator("form").filter({hasText:"Courtier · Cabinet fictif Nord"}).locator("button").click();
  await page.waitForURL("**/courtier*");
  await page.getByRole("link",{name:/Essayer le contrôle/}).click();
  await expect(page.getByRole("heading",{name:"Contrôle des revenus"})).toBeVisible();
  const champ=page.locator('.paie input[name="montant"]');
  await expect(champ).toHaveValue(/2.?485,00/);
  const position=await page.locator(".paie").evaluate(el=>{
    const gauche=el.querySelector(".preuve-correction")!.getBoundingClientRect();
    const droite=el.querySelector(".lecteur")!.getBoundingClientRect();
    return [gauche.right<droite.left, droite.width>gauche.width*1.7];
  });
  expect(position).toEqual([true,true]);
  await page.getByRole("button",{name:"Corriger",exact:true}).click();
  await champ.fill("2500");
  await page.getByRole("button",{name:"Valider",exact:true}).click();
  await expect(page.getByText(/Exemple validé/)).toBeVisible();
  await page.reload();
  await expect(champ).toHaveValue(/2.?485,00/);
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test("Reprise du neuf et largeur de l’accueil",async({page})=>{
  await page.goto("/");
  for(const width of [320,390,412,768,1024,1366,1440,1586]){
    await page.setViewportSize({width,height:840});
    await page.evaluate(()=>document.fonts.ready.then(()=>true));
    const cadre=await page.evaluate(()=>{
      const titre=document.querySelector("main h1")!.getBoundingClientRect();
      return document.documentElement.scrollWidth<=innerWidth && titre.left>=0 && titre.right<=innerWidth;
    });
    expect(cadre,"Accueil "+width).toBe(true);
  }
  await page.goto("/client");
  const bien=page.locator('[name="typeBien"]');
  await bien.selectOption("neuf");
  await page.reload();
  await page.locator(".reprendre").click();
  await expect(bien).toHaveValue("neuf");
});

test("Doublon initial et conservation lors du retour des calculatrices",async({page})=>{
  await page.goto("/client");
  await page.locator('.etapes a[href="#pieces"]').click();
  const champs=page.locator('input[name^="bulletin_"]');
  for(const i of [0,1]) await champs.nth(i).setInputFiles("fixtures/preuve-clic/camille-2025-12.pdf");
  await expect(page.getByText(/Doublon détecté/)).toBeVisible();
  await expect(page.locator(".client-grid #pieces progress")).toHaveAttribute("value","1");
  await page.locator('.nav-links a[href="/calculatrices"]').click();
  await page.locator(".retour-projet").click();
  await expect(page.getByText(/Doublon détecté/)).toBeVisible();
  expect(await champs.first().evaluate((el:HTMLInputElement)=>el.files?.length)).toBe(1);
});

test("Invitation, réception et validation de la pré-étude en deux sessions",async({page,browser,baseURL})=>{
  test.setTimeout(110000);
  const pro=await browser.newPage({baseURL,viewport:{width:1366,height:850}});
  try{
    await pro.goto("/demo-acteur");
    await pro.locator("form").filter({hasText:"Courtier · Cabinet fictif Nord"}).locator("button").click();
    await pro.getByRole("button",{name:/Nouveau dossier/}).click();
    const invitation=pro.getByLabel("Lien d’invitation");
    await expect(invitation).toBeVisible();
    const lien=await invitation.inputValue();
    await page.goto(lien);
    await expect(page.locator("select[name=cabinetDestinataire]")).toBeDisabled();
    const nom="Recette fictive "+Date.now();
    await page.locator('[name="nom"]').fill(nom);
    await page.locator('.etapes a[href="#pieces"]').click();
    const fichiers=page.locator('.client-grid input[type="file"]');
    const nombre=await fichiers.count();
    expect(nombre).toBeGreaterThan(6);
    // Fiches de transport uniquement. La reconnaissance est testée séparément.
    const sharp=(await import("sharp")).default;
    for(let i=0;i<nombre;i++){
      const champ=fichiers.nth(i);
      const cle=await champ.getAttribute("name");
      const svg='<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200"><rect width="100%" height="100%" fill="white"/><text x="50" y="130" font-size="26">SPECIMEN FICTIF '+i+' '+cle+'</text></svg>';
      await champ.setInputFiles({name:"specimen-"+i+".png",mimeType:"image/png",buffer:await sharp(Buffer.from(svg)).png().toBuffer()});
    }
    await page.locator('.etapes a[href="#envoi"]').click();
    await page.locator('[name="confirmation"]').check();
    await page.locator("button.submit").click();
    await page.waitForURL("**/client/suivi/*",{timeout:15000});
    const ouvrir=pro.getByRole("button",{name:"Ouvrir le dossier de "+nom});
    await pro.bringToFront();
    await expect(ouvrir).toBeVisible({timeout:22000});
    await ouvrir.click();
    await pro.locator('#suivi button[value="examen"]').click();
    await page.bringToFront();
    await expect(page.locator(".mobile-client .actuel")).toHaveText(/En cours de vérification/,{timeout:22000});
    const revue=pro.locator('[name="revuePieces"]');
    if(await revue.count()) await revue.check();
    await pro.locator('#suivi button[value="valider"]').click();
    await page.bringToFront();
    await expect(page.locator(".mobile-client .actuel")).toHaveText(/Pré-étude validée/,{timeout:22000});
    await page.goto(lien);
    await expect(page.getByRole("heading",{name:"Invitation indisponible"})).toBeVisible();
    await expect(page.locator(".client-grid")).toHaveCount(0);
  }finally{await pro.close();}
});

test("Bulletin déposé dans domicile : réception sous réserve",async({page})=>{
  await page.goto("/client");
  await page.locator('input[name=domicile]').setInputFiles("fixtures/preuve-clic/camille-2025-12.pdf");
  await page.locator('.etapes a[href="#envoi"]').click();
  await page.locator('[name=confirmation]').check();
  await page.locator("button.submit").click();
  await page.waitForURL("**/client/suivi/*",{timeout:15000});
  await page.locator(".pied-mobile").getByText("Documents").click();
  const reserve=page.locator(".mobile-client details").filter({hasText:"domicile"}).first();
  await expect(reserve.locator("summary")).toContainText("À vérifier");
  await reserve.locator("summary").click();
  await expect(reserve).toContainText("bulletin possible en page 1");
});

test("Accès à la preuve cloisonné entre les profils de démo",async({page})=>{
  const id=process.env.RECETTE_FICHIER;
  if(!id||!process.env.RECETTE_AB)throw Error("Fixtures absentes");
  for(const profil of ["courtier-sud","agence-orpi-a","collab-nord-revoque","client-demo"]){
    await page.goto("/demo-acteur");
    await page.locator('main form:has(input[name=acteur][value="'+profil+'"]) button').click();
    await page.waitForURL(/\/(courtier|agence|client)$/);
    expect((await page.request.get("/document-analyse/"+id+"?apercu=1")).status()).toBe(403);
    await page.goto("/courtier?dossier="+process.env.RECETTE_AB);
    await expect(page.locator("#assistant")).toHaveCount(0);
  }
});

test("Assistant fixe sur ordinateur sans zoom mobile", async({browser,baseURL})=>{
  const page=await browser.newPage({baseURL,isMobile:false,hasTouch:false,viewport:{width:1366,height:768}});
  try{
    if(!process.env.RECETTE_C)throw Error("Fixture C absente");
    await page.goto("/demo-acteur");
    await page.locator('main form:has(input[value="courtier-nord"]) button').click();
    await page.waitForURL("**/courtier*");
    await page.goto("/courtier?dossier="+process.env.RECETTE_C);
    const champ=page.locator("#assistant input");
    for(const width of [1366,1586]){
      await page.setViewportSize({width,height:768});
      console.log("Assistant bureau",width,await champ.boundingBox());
      await expect(champ).toBeInViewport({ratio:1});
      await page.evaluate(()=>window.scrollTo({top:document.body.scrollHeight,behavior:"instant"}));
      await expect(champ).toBeInViewport({ratio:1});
      await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
    }
    await champ.fill("Quelles commissions ?");
    await champ.press("Enter");
    const lien=page.locator("#assistant article a").first();
    await expect(lien).toContainText("8,50");
    const url=new URL((await lien.getAttribute("href"))!,page.url());
    await lien.click();
    await expect.poll(async()=> (await page.locator(".preuve-media").first().getAttribute("src"))?.split("&")[0]).toBe("/document-analyse/"+url.searchParams.get("preuve")+"?apercu="+url.searchParams.get("page"));
  }finally{await page.close();}
});

test("Navigation client et mouvement réduit", async ({page})=>{
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto("/client");
  const projet=page.locator(".client-grid .projet").first();
  await expect(projet).toHaveCSS("animation-name","epure-entree");
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.locator('.etapes a[href="#envoi"]').click();
  await expect(page.locator(".client-grid .validation-client")).toHaveCSS("animation-name","none");
  await expect(page.locator('[name="confirmation"]')).toBeVisible();
});
