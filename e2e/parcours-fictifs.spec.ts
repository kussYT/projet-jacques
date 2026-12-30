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
  await page.goto("/courtier?dossier=" + ab);
  await page.locator('a[href*="preuve=' + fichier + '"][href*="focus="]').first().click();
  const preuve = page.locator(".preuve-panneau");
  await expect(preuve).toContainText("Jordan Leroy");
  await expect(preuve).toContainText("2026-01");
  await expect(preuve).toContainText("page 1");
  await expect.poll(() => preuve.locator("img.preuve-media").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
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
    await assistant.locator("button").click();
    await expect(assistant.locator("input")).toBeEnabled();
  }
  await demander("Quels sont les salaires ?");
  const source = assistant.locator('a[href*="preuve=' + fichier + '"]').filter({hasText:"2026-01"}).first();
  await expect(source).toContainText(test.info().project.name === "mobile-iphone" ? /Relecture courtier 2.?201/ : /Relecture courtier 2.?202/);
  await expect(source).toHaveAttribute("href", /page=1/);
  if (process.env.RECETTE_IA === "1") await expect(assistant).toContainText("Classement par IA locale");
  await demander("Quelles pièces manquent ?");
  await expect(assistant).toContainText("Pièces manquantes");
  await demander("Faut-il accepter le crédit ?");
  await expect(assistant).toContainText("La décision de financement");
  await expect(assistant.locator("a")).toHaveCount(0);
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
