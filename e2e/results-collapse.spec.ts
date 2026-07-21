import { test, expect } from '@playwright/test';

// Régression : dans l'onglet Résultats, fermer le détail de la solution ouverte
// ne doit PAS le rouvrir automatiquement. Un useEffect « ré-ouvrir la première
// visible » ne doit s'appliquer que lorsqu'un filtre masque la carte ouverte,
// pas lorsque l'utilisateur la referme volontairement (expandedSolution = null).

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('fermer le détail de la solution ouverte le laisse fermé (pas de réouverture auto)', async ({ page }) => {
  // Base vide → boîtes d'exemple. Un petit produit rentre dans les 2 → résultats.
  await page.getByRole('tab', { name: /search/i }).click();
  await page.getByRole('button', { name: 'cm', exact: true }).click();
  await page.getByLabel(/quantity/i).fill('2');
  await page.getByLabel(/length/i).fill('5');
  await page.getByLabel(/width/i).fill('5');
  await page.getByLabel(/height/i).fill('5');
  await page.getByRole('button', { name: /find optimal packaging solutions/i }).click();

  // La meilleure solution est dépliée par défaut : exactement une vue 3D montée.
  const canvases = page.locator('.box-visualization-container canvas');
  await expect(canvases).toHaveCount(1, { timeout: 10_000 });

  // Fermer ce détail en cliquant sur l'en-tête de la carte ouverte (le titre de
  // la boîte fait partie de la zone cliquable qui bascule l'ouverture).
  await page.locator('.MuiCard-root').first().getByText(/carton/i).first().click();

  // Il doit RESTER fermé : plus aucune vue 3D montée.
  // (Avant le correctif, l'effet le rouvrait aussitôt → count restait 1.)
  await expect(canvases).toHaveCount(0);
});
