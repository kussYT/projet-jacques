import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const scenarios = JSON.parse(
  readFileSync(join(process.cwd(), "fixtures/recette-abc/scenarios.json"), "utf8"),
);

async function choisirActeur(page: import("@playwright/test").Page, label: string) {
  await page.goto("/demo-acteur");
  await expect(page.getByRole("heading", { name: /Acteur démo/i })).toBeVisible();
  await Promise.all([
    page.waitForURL(/\/(courtier|agence|cabinet|client)/),
    page.locator("form").filter({ hasText: label }).locator("button").click(),
  ]);
}

test.describe("JACQ-66 recette mobile A/B/C (fictif)", () => {
  test("accueil + navigation client / courtier visibles", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Mon projet immobilier").first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Créer un dossier/i })).toBeVisible();
    const menu=page.getByRole("navigation",{name:"Navigation principale"});
    const switcher=page.getByRole("group",{name:"Changer de vue de démonstration"});
    await expect(menu.getByText("Mes justificatifs")).toBeVisible();
    await expect(menu.getByText("Agenda")).toHaveCount(0);
    await switcher.getByRole("button",{name:"Courtier"}).click();
    await expect(page).toHaveURL(/\/courtier$/);
    await expect(menu.getByText("Agenda")).toBeVisible();
    await expect(menu.getByText("Mes justificatifs")).toHaveCount(0);
    await menu.getByRole("link",{name:"Calculatrices"}).click();
    await expect(page).toHaveURL(/\/calculatrices$/);
    await expect(menu.getByText("Agenda")).toBeVisible();
    await switcher.getByRole("button",{name:"Client"}).click();
    await expect(page).toHaveURL(/\/client$/);
    await expect(menu.getByText("Mes justificatifs")).toBeVisible();
    await expect(menu.getByText("Agenda")).toHaveCount(0);
  });

  test("client : formulaire projet fictif (brouillon)", async ({ page }) => {
    await page.goto("/client");
    await expect(page.getByRole("heading", { name: /Mon projet immobilier/i })).toBeVisible();
    await page.locator('input[name="nom"]').fill("Recette Phase7 Fictif A");
    await page.locator('input[name="nomEmprunteur"]').fill("Alex Martin");
    await expect(page.locator('input[name="prix"]')).toBeVisible();
    await expect(page.getByRole("button", { name: /Reprendre le brouillon/i })).toBeVisible();
  });

  test("acteur démo : bascule courtier-nord puis agence", async ({ page }) => {
    await choisirActeur(page, "Courtier · Cabinet fictif Nord");
    await expect(page).toHaveURL(/courtier/);

    await choisirActeur(page, "Agence Orpi A fictive");
    await expect(page).toHaveURL(/agence/);
    await expect(page.getByText(/accès pièces/i)).toBeVisible();
  });

  test("courtier : liste dossiers seed (preuve-clic / dossier C)", async ({ page }) => {
    await choisirActeur(page, "Courtier · Cabinet fictif Nord");
    await page.goto("/courtier");
    await expect(page.getByRole("heading", { name: "Dossiers clients" })).toBeVisible({
      timeout: 30_000,
    });
    await page.getByRole("searchbox").fill("introuvable-fixture-xyz");
    await expect(page.getByRole("status")).toContainText("Aucun résultat");
    await page.getByRole("button",{name:"Effacer les filtres"}).click();
    await page.getByRole("searchbox").fill("camille");
    await expect(
      page.getByRole("button", { name: /Camille Martin & Jordan Leroy/i }).first(),
    ).toBeVisible();
  });

  test("point d’arrêt 1 : agence ne doit pas servir le contenu pièce", async ({ page }) => {
    await choisirActeur(page, "Agence Orpi A fictive");
    await page.goto("/agence");
    await expect(page.getByRole("heading", { name: /Espace agence/i })).toBeVisible();
    await expect(page.getByText(/accès pièces/i)).toBeVisible();

    const fichier = process.env.RECETTE_FICHIER;
    if (!fichier) throw new Error("Fichier fictif de référence manquant");
    const url = "/document-analyse/" + fichier;
    expect((await page.request.get(url)).status()).toBe(403);
    expect((await page.request.get(url + "?apercu=1")).status()).toBe(403);
    await choisirActeur(page, "Courtier · Cabinet fictif Sud");
    expect((await page.request.get(url)).status()).toBe(403);
    expect((await page.request.get(url + "?apercu=1")).status()).toBe(403);
    await choisirActeur(page, "Courtier · Cabinet fictif Nord");
    expect((await page.request.get(url)).status()).toBe(200);
    const rendu = await page.request.get(url + "?apercu=1");
    expect(rendu.headers()["content-type"]).toBe("image/png");
    expect(rendu.headers()["cache-control"].split(",").map(v => v.trim())).toContain("no-store");
    expect((await page.request.get(url + "?apercu=0")).status()).toBe(400);
  });

  test("métadonnées scénarios A/B/C chargées", async () => {
    expect(scenarios.dossiers.A).toBeTruthy();
    expect(scenarios.dossiers.B).toBeTruthy();
    expect(scenarios.dossiers.C).toBeTruthy();
    expect(scenarios.pointsArret).toHaveLength(7);
  });
});
