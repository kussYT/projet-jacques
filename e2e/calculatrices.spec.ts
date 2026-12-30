import {test, expect} from "@playwright/test";

test("Calculatrices communes : du budget sans taux à la comparaison", async ({page}) => {
  await page.goto("/");
  const lien = page.getByRole("link",{name:/Calculatrices/});
  await expect(lien).toHaveAttribute("href","/calculatrices");
  const [outil] = await Promise.all([page.waitForEvent("popup"), lien.click()]);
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
  await expect(outil.locator("tbody tr")).toHaveCount(3);
  await expect(bilan).toContainText(/1\s?391,90/);
  expect(await outil.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await outil.getByLabel("Durée (années)").fill("-1");
  await expect(bilan).toContainText("Corrigez");
  await outil.getByRole("button",{name:"Réinitialiser"}).click();
  await expect(outil.getByLabel("Taux nominal")).toHaveValue("");
});
