import {test, expect} from "@playwright/test";

test("Calculatrices communes : du budget sans taux à la comparaison", async ({page}) => {
  await page.goto("/");
  const lien = page.getByRole("link",{name:/Calculatrices/});
  await expect(lien).toHaveAttribute("href","/calculatrices");
  await lien.click();
  await expect(page).toHaveURL(/\/calculatrices$/);
  const [outil] = await Promise.all([page.waitForEvent("popup"), page.getByRole("link",{name:/Nouvel onglet/}).click()]);
  await outil.getByLabel("Revenus mensuels").fill("4000");
  await outil.getByLabel("Crédits en cours").fill("200");
  const bilan = outil.locator("aside");
  await expect(bilan).toContainText(/1\s?200,00/);
  await expect(outil.locator("table")).toHaveCount(0);
  await outil.getByLabel("Prix du bien").fill("250000");
  await outil.getByLabel("Apport").fill("20000");
  await outil.getByLabel("Frais d’acquisition").fill("10000");
  await outil.getByLabel("Assurance annuelle").fill("0");
  await outil.getByLabel("Taux nominal").fill("0");
  await expect(bilan).toContainText(/1\s?000,00/);
  await expect(bilan).toContainText(/288\s?000/);
  await outil.getByLabel("Taux nominal").fill("3,5");
  await expect(bilan.locator("tbody tr")).toHaveCount(3);
  await expect(bilan).toContainText(/1\s?391,90/);
  expect(await outil.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await outil.getByLabel("Durée (années)").fill("-1");
  await expect(bilan).toContainText("Corrigez");
  await outil.getByRole("button",{name:"Réinitialiser"}).click();
  await expect(outil.getByLabel("Taux nominal")).toHaveValue("");
});

test("Comparaison à capital constant et export de la dernière année",async({page})=>{
  await page.goto("/calculatrices");
  await page.getByLabel("Prix du bien").fill("240000");
  await page.getByLabel("Taux nominal").fill("3,5");
  await page.getByText("Garder cette offre comme référence").click();
  await page.getByLabel("Taux nominal").fill("3");
  await expect(page.getByRole("status")).toContainText("de moins");
  await page.getByLabel("Année du prêt").selectOption("20");
  const fin=page.getByRole("region",{name:"Échéances mensuelles"}).locator("tbody tr").last();
  await expect(fin.locator("th")).toHaveText("240");
  await expect(fin.locator("td").last()).toHaveText(/^0,00\s€/);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const [csv]=await Promise.all([page.waitForEvent("download"),page.getByText("Télécharger les 240").click()]);
  const contenu=await (await import("node:fs/promises")).readFile(await csv.path(),"utf8");
  expect(contenu.split("\r\n")).toHaveLength(241);
  expect(contenu.endsWith(";0,00")).toBeTruthy();
  await page.getByLabel("Apport").fill("5000");
  await expect(page.getByText("Garder cette offre comme référence")).toBeVisible();
});

test("Regroupement : distinguer baisse de mensualité et surcoût", async({page})=>{
  await page.goto("/calculatrices");
  await page.getByText("Regrouper mes crédits").click();
  await page.getByText("Essayer un exemple fictif").click();
  await expect(page.getByTestId("difference")).toContainText("Surcoût");
  await expect(page.locator("aside")).toContainText(/19\s?500,00/);
  await expect(page.getByText("Télécharger les 60 échéances")).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByText("Ajouter un crédit").click();
  await expect(page.getByTestId("difference")).toHaveCount(0);
  await page.getByText("Retirer le crédit 3").click();
  await page.getByLabel("Taux nominal").fill("0");
  await expect(page.getByTestId("difference")).toContainText("Économie");
  await page.getByLabel("Mois restants").first().fill("1");
  await expect(page.locator("fieldset").getByRole("alert")).toContainText("ne couvrent pas");
  await expect(page.getByTestId("difference")).toHaveCount(0);
});

test("Dossier et calculatrice gardent la saisie dans le même onglet", async ({page})=>{
  await page.goto("/client");
  await page.locator('[name="nom"]').fill("Dossier temporaire");
  await page.locator('input[name^="bulletin_"]').first().setInputFiles("fixtures/preuve-clic/camille-2025-12.pdf");
  const outils=page.getByRole("navigation").getByRole("link",{name:"Calculatrices"});
  await outils.click();
  await page.getByLabel("Revenus mensuels du foyer").fill("3140");
  await page.getByRole("link",{name:/Retour au dossier/}).click();
  await expect(page.locator('[name="nom"]')).toHaveValue("Dossier temporaire");
  await expect(page.locator('input[name^="bulletin_"]').first()).toHaveValue(/camille-2025-12.pdf/);
  await outils.click();
  await expect(page.getByLabel("Revenus mensuels du foyer")).toHaveValue("3140");
});
