import { test, expect } from "@playwright/test";

test.describe("JACQ-97 écran Justificatifs client (mobile)", () => {
  test("liste personnalisée, compteurs, formats PDF/JPEG/PNG", async ({ page }) => {
    await page.goto("/client");
    await expect(page.getByRole("heading", { name: /Mon projet immobilier/i })).toBeVisible();

    const justifs = page.getByTestId("justificatifs-client");
    await page.locator('.etapes a[href="#pieces"]').click();
    await justifs.scrollIntoViewIfNeeded();
    await expect(justifs.getByRole("heading", { name: "Justificatifs" })).toBeVisible();

    // Plus de « tous formats »
    await expect(justifs).not.toContainText(/tous formats/i);
    await expect(justifs).toContainText(/PDF, JPEG ou PNG/i);

    // Compteurs initiaux (salarié par défaut)
    await expect(justifs.getByText(/derniers bulletins/i).first()).toBeVisible();
    await expect(justifs.getByText(/0\/\d+ reçus/i).first()).toBeVisible();
    await expect(justifs.getByText(/Mois attendus/i).first()).toBeVisible();

    // Co-emprunteur → liste propre + avis commun + compte joint
    await page.locator('.etapes a[href="#projet"]').click();
    await page.locator('input[name="coemprunteur"]').check();
    await expect(justifs.locator('[data-groupe$="_avis"]')).toHaveCount(2);
    await page.locator('[name="avisCommun"]').check();
    await page.locator('[name="nbEmp"]').fill("2");
    await page.locator('[name="compteJoint"]').check();
    await expect(justifs.locator('[data-groupe^="compte_"]')).toHaveCount(4);
    await page.locator('input[name="nbCredits"]').fill("3");

    await page.locator('.etapes a[href="#pieces"]').click();
    await expect(justifs.getByText(/Par personne/i)).toBeVisible();
    await expect(justifs.getByText(/Pièces communes du foyer/i)).toBeVisible();
    await expect(justifs.getByText(/2 derniers avis d.imposition/i).first()).toBeVisible();
    await expect(justifs.getByText(/Compte joint/i).first()).toBeVisible();
    await expect(justifs.getByText(/Par crédit/i)).toBeVisible();
    await expect(justifs.locator('[data-groupe^="credit_"]')).toHaveCount(3);

    // accept restreint sur un dépôt
    const input = justifs.locator('input[type="file"]').first();
    await expect(input).toHaveAttribute("accept", /pdf/i);
    await expect(input).toHaveAttribute("accept", /jpeg|jpg|png/i);

    // Envoi incomplet toujours possible
    await expect(justifs.getByText(/dossier incomplet/i)).toBeVisible();
    await page.getByRole("link",{name:/Vérifier mon dossier/}).click();
    await expect(page.getByRole("button", { name: /Envoyer le dossier/i })).toBeEnabled();
  });

  test("analyse lot : plus de « tous formats »", async ({ page }) => {
    await page.goto("/client");
    // Page client dépôt — le texte analyse est sur le suivi ; on vérifie aussi l’accueil formats.
    await expect(page.getByTestId("justificatifs-client")).toContainText("PDF, JPEG ou PNG");
    await expect(page.locator("body")).not.toContainText("Tous formats acceptés");
  });
});
