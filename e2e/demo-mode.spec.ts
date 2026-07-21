import { test, expect, Page } from '@playwright/test';

// Le mode démo change l'état initial « base vide » : deux vraies boîtes d'exemple
// sont seedées et une bannière s'affiche sur l'écran d'accueil, jusqu'à ce que
// l'utilisateur enregistre ses propres boîtes.

const attachErrorCollectors = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  return errors;
};

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('base vide : bannière démo + 2 boîtes d’exemple utilisables pour une recherche', async ({ page }) => {
  const errors = attachErrorCollectors(page);

  // --- Écran d'accueil (Search) : la bannière mode démo est présente ---
  await page.getByRole('tab', { name: /search/i }).click();
  await expect(page.getByText('Mode démo')).toBeVisible();
  await expect(page.getByText(/seules des boîtes d.exemple sont présentes/i)).toBeVisible();

  // --- Box Management : les 2 vraies boîtes d'exemple existent ---
  await page.getByRole('tab', { name: /box management/i }).click();
  await expect(page.getByRole('cell', { name: 'Petit carton' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Grand carton' })).toBeVisible();

  // --- Search : on peut « essayer » l'outil sur les boîtes d'exemple ---
  await page.getByRole('tab', { name: /search/i }).click();
  await page.getByRole('button', { name: 'cm', exact: true }).click(); // produit en cm (boîtes en cm)
  await page.getByLabel(/quantity/i).fill('2');
  await page.getByLabel(/length/i).fill('5');
  await page.getByLabel(/width/i).fill('5');
  await page.getByLabel(/height/i).fill('5');
  await page.getByRole('button', { name: /find optimal packaging solutions/i }).click();

  // Une solution s'affiche avec l'une des boîtes d'exemple → elles sont réelles.
  await expect(page.getByText(/petit carton|grand carton/i).first()).toBeVisible({ timeout: 10_000 });

  expect(errors, `erreurs console/page:\n${errors.join('\n')}`).toEqual([]);
});

test('enregistrer une vraie boîte retire les exemples et la bannière', async ({ page }) => {
  // La bannière est visible au départ.
  await page.getByRole('tab', { name: /search/i }).click();
  await expect(page.getByText('Mode démo')).toBeVisible();

  // Ajouter sa propre boîte.
  await page.getByRole('tab', { name: /box management/i }).click();
  await page.getByRole('button', { name: /add new box/i }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/box name/i).fill('Ma caisse');
  await dialog.getByLabel(/length/i).fill('30');
  await dialog.getByLabel(/width/i).fill('20');
  await dialog.getByLabel(/height/i).fill('15');
  await dialog.getByRole('button', { name: /^add$/i }).click();

  // Les boîtes d'exemple ont disparu, seule la boîte perso reste.
  await expect(page.getByRole('cell', { name: 'Ma caisse' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Petit carton' })).toHaveCount(0);
  await expect(page.getByRole('cell', { name: 'Grand carton' })).toHaveCount(0);

  // La bannière a disparu de l'écran d'accueil.
  await page.getByRole('tab', { name: /search/i }).click();
  await expect(page.getByText('Mode démo')).toHaveCount(0);
});
