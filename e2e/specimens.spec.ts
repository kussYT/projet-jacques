import { test, expect } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Uniquement les deux spécimens pédagogiques connus, sur serveur local.
const dir = process.env.RECETTE_SPECIMENS;
if (dir) {
  const releve = join(dir, "releve.png");
  const formulaire = join(dir, "form.pdf");
  const hash = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");
test("Contrôle manuel du formulaire 2042 et du petit relevé pédagogique", async ({page}) => {
  expect(new URL(test.info().project.use.baseURL!).hostname).toBe("127.0.0.1");
  expect(hash(releve)).toBe("5a9ae54cddea8c06ba11adebfd10747c02922b147c80e7e16368f826b06e013d");
  expect(hash(formulaire)).toBe("aeea58226846a14ae2e0d169c6339a21000d4c0e461a2aab4bd21fcc59701e5e");
  await page.goto("/client");
  await page.locator('[name="cabinetDestinataire"]').selectOption("cabinet-fictif-nord");
  await page.locator('input[name$="_releve_1"]').first().setInputFiles(releve);
  await page.locator('input[name^="avis_"]').first().setInputFiles(formulaire);
  await page.locator('.etapes a[href="#envoi"]').click();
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
  await expect(page.getByText(/Déclaration 2042 détectée/).first()).toBeVisible();
  await expect(page.getByText(/Image trop petite/i).first()).toBeAttached();
  expect((await page.pdf()).length).toBeGreaterThan(1000);
});
}
