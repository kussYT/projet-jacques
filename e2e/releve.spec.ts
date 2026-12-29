import { test, expect } from "@playwright/test";

test("Relevé fictif déposé, analysé puis retrouvé par le courtier", async ({page}) => {
  await page.goto("/client");
  await page.locator('[name="cabinetDestinataire"]').selectOption("cabinet-fictif-nord");
  await page.locator('input[name$="_releve_1"]').first().setInputFiles("fixtures/dossier-c/releve-janvier-2026.pdf");
  await page.locator('[name="confirmation"]').check();
  await page.locator("button.submit").click();
  await page.waitForURL("**/client/suivi/*");
  const dossier = page.url().split("/").pop();
  await page.locator(".lot-form button").click();
  await expect(page.locator(".lot-form [aria-live]")).toContainText("Analyse terminée", {timeout:40000});
  await page.goto("/demo-acteur");
  await page.locator("form").filter({hasText:"Courtier · Cabinet fictif Nord"}).locator("button").click();
  await page.waitForURL("**/courtier*");
  await page.goto("/courtier?dossier=" + dossier);
  await page.locator('[name="question"]').fill("Quels crédits apparaissent ?");
  await page.locator(".assistant button").click();
  const sources = page.locator(".assistant a");
  await expect(sources.first()).toContainText("Échéance possible");
  await expect(sources.first()).toHaveAttribute("href", /preuve=.+page=1/);
  await page.locator(".preparer summary").click();
  await page.locator('.preparer input').fill("2027-01-08T10:00");
  await expect(page.locator(".preparer a")).toHaveAttribute("download","rappel.ics");
  await page.emulateMedia({media:"print"});
  await expect(page.locator(".fiche-pdf")).toBeVisible();
  await expect(page.locator(".inbox")).toBeHidden();
});
