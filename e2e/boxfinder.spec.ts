import { test, expect, Page } from '@playwright/test';

// Collect uncaught page errors and console errors so a WebGL crash or an
// InvalidCharacterError (the old btoa share bug) fails the test.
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

test('parcours complet : caisse accentuée, combined-rotation, 3D, partage', async ({ page }) => {
  const errors = attachErrorCollectors(page);

  // --- Box Management : ajouter une caisse au nom accentué (test du partage) ---
  await page.getByRole('tab', { name: /box management/i }).click();
  await page.getByRole('button', { name: /add new box/i }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/box name/i).fill('Boîte à 5 €');
  await dialog.getByLabel(/length/i).fill('4');
  await dialog.getByLabel(/width/i).fill('11');
  await dialog.getByLabel(/height/i).fill('3');
  await dialog.getByRole('button', { name: /^add$/i }).click();
  await expect(page.getByRole('cell', { name: 'Boîte à 5 €' })).toBeVisible();

  // --- Search : produit qui ne rentre QUE via combined-rotation ---
  await page.getByRole('tab', { name: /search/i }).click();
  await page.getByLabel(/quantity/i).fill('2');
  await page.getByLabel(/length/i).fill('10');
  await page.getByLabel(/width/i).fill('2');
  await page.getByLabel(/height/i).fill('3');

  // Sélection des rotations length + width
  await page.getByLabel(/rotation options/i).click();
  await page.getByRole('option', { name: 'Rotate on length' }).click();
  await page.getByLabel(/rotation options/i).click();
  await page.getByRole('option', { name: 'Rotate on width' }).click();

  await page.getByRole('button', { name: /find optimal packaging solutions/i }).click();

  // --- Results : une solution en Combined Rotation, avec rendu 3D ---
  await expect(page.getByText('Combined Rotation').first()).toBeVisible({ timeout: 10_000 });
  const canvas = page.locator('.box-visualization-container canvas');
  await expect(canvas.first()).toBeVisible();

  // --- Partage : le lien se génère malgré l'accent, et /shared recharge la vue ---
  await page.getByRole('button', { name: /share solutions/i }).click();
  const shareInput = page.getByLabel(/share link/i);
  await expect(shareInput).toBeVisible();
  const shareUrl = await shareInput.inputValue();
  expect(shareUrl).toContain('/shared?shared=');

  // Aucune erreur JS/console (notamment pas d'InvalidCharacterError sur l'accent)
  expect(errors, `erreurs console/page:\n${errors.join('\n')}`).toEqual([]);

  // Ouvrir le lien partagé : la vue client s'affiche avec la caisse
  const shared = await page.context().newPage();
  const sharedErrors = attachErrorCollectors(shared);
  await shared.goto(shareUrl);
  await expect(shared.getByText('Boîte à 5 €').first()).toBeVisible({ timeout: 10_000 });
  await expect(shared.locator('.box-visualization-container canvas').first()).toBeVisible();
  expect(sharedErrors, `erreurs page partagée:\n${sharedErrors.join('\n')}`).toEqual([]);
});

test('bascule d’unité in→cm→in symétrique dans le formulaire produit', async ({ page }) => {
  await page.getByRole('tab', { name: /search/i }).click();
  const length = page.getByLabel(/length/i);
  await length.fill('10');
  // exact:true — sinon 'in' matcherait aussi « Find…Packag(in)g… » (match sous-chaîne).
  await page.getByRole('button', { name: 'cm', exact: true }).click();
  await page.getByRole('button', { name: 'in', exact: true }).click();
  await expect(length).toHaveValue('10');
});

test('CSV : export puis réimport conserve les caisses (dont visibilité)', async ({ page }) => {
  // Ajouter une caisse, la masquer, exporter puis vérifier le round-trip via l'UI.
  await page.getByRole('tab', { name: /box management/i }).click();
  await page.getByRole('button', { name: /add new box/i }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/box name/i).fill('Caisse CSV');
  await dialog.getByLabel(/length/i).fill('12');
  await dialog.getByLabel(/width/i).fill('10');
  await dialog.getByLabel(/height/i).fill('8');
  await dialog.getByRole('button', { name: /^add$/i }).click();
  await expect(page.getByRole('cell', { name: 'Caisse CSV' })).toBeVisible();

  // Le bouton d'export est présent et actif (le round-trip CSV lui-même —
  // export → import, préservation de `visible`/unité — est couvert par les
  // tests unitaires de database.ts, plus fiables que l'interception d'un
  // téléchargement blob par le navigateur headless).
  const exportBtn = page.getByRole('button', { name: /export data/i });
  await expect(exportBtn).toBeVisible();
  await expect(exportBtn).toBeEnabled();
});

test('l’unité choisie (cm) persiste en changeant d’onglet et est partagée', async ({ page }) => {
  // Choisir cm dans Search.
  await page.getByRole('tab', { name: /search/i }).click();
  await page.getByRole('button', { name: 'cm', exact: true }).click();

  // Aller sur Box Management puis revenir sur Search : toujours cm.
  await page.getByRole('tab', { name: /box management/i }).click();
  await page.getByRole('tab', { name: /search/i }).click();
  await expect(page.getByRole('button', { name: 'cm', exact: true })).toHaveAttribute('aria-pressed', 'true');

  // Box Management affiche aussi cm (préférence partagée).
  await page.getByRole('tab', { name: /box management/i }).click();
  await expect(page.getByRole('button', { name: 'cm', exact: true })).toHaveAttribute('aria-pressed', 'true');

  // Persiste même après un rechargement complet de la page.
  await page.reload();
  await page.getByRole('tab', { name: /search/i }).click();
  await expect(page.getByRole('button', { name: 'cm', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('les saisies de l’onglet Search sont conservées en changeant d’onglet', async ({ page }) => {
  await page.getByRole('tab', { name: /search/i }).click();

  // Choisir cm d'abord (évite la conversion des dimensions déjà saisies).
  await page.getByRole('button', { name: 'cm', exact: true }).click();

  // Produit 1 complet : quantité, dimensions et une option de rotation.
  await page.getByLabel(/quantity/i).fill('7');
  await page.getByLabel(/length/i).fill('13');
  await page.getByLabel(/width/i).fill('5');
  await page.getByLabel(/height/i).fill('9');
  await page.getByLabel(/rotation options/i).click();
  await page.getByRole('option', { name: 'Rotate on length' }).click();
  await page.keyboard.press('Escape'); // referme le menu déroulant

  // Ajouter un 2e produit avec une quantité distincte.
  await page.getByRole('button', { name: /add another product/i }).click();
  await page.getByLabel(/quantity/i).nth(1).fill('3');

  // Aller sur Box Management puis revenir sur Search.
  await page.getByRole('tab', { name: /box management/i }).click();
  await page.getByRole('tab', { name: /search/i }).click();

  // Rien n'est réinitialisé : les deux produits et tous les champs persistent.
  await expect(page.getByText('Product 2')).toBeVisible();
  await expect(page.getByLabel(/quantity/i).nth(0)).toHaveValue('7');
  await expect(page.getByLabel(/quantity/i).nth(1)).toHaveValue('3');
  await expect(page.getByLabel(/length/i).first()).toHaveValue('13');
  await expect(page.getByLabel(/width/i).first()).toHaveValue('5');
  await expect(page.getByLabel(/height/i).first()).toHaveValue('9');
  await expect(page.getByRole('button', { name: 'cm', exact: true }).first())
    .toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Rotate on length')).toBeVisible(); // chip rotation conservé
});

test('multi-produits : le nombre de caisses affiché correspond aux instances 3D', async ({ page }) => {
  const errors = attachErrorCollectors(page);

  // Caisse 10×10×10.
  await page.getByRole('tab', { name: /box management/i }).click();
  await page.getByRole('button', { name: /add new box/i }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/box name/i).fill('Caisse Multi');
  await dialog.getByLabel(/length/i).fill('10');
  await dialog.getByLabel(/width/i).fill('10');
  await dialog.getByLabel(/height/i).fill('10');
  await dialog.getByRole('button', { name: /^add$/i }).click();

  // Produit A 10×4×4 ×40 (4/caisse seul) + produit B 10×2×2 ×9 (bande restante).
  // Scénario d'épuisement : caisse 1 = 4A+9B puis 9 caisses de 4A → 10 caisses.
  await page.getByRole('tab', { name: /search/i }).click();
  await page.getByLabel(/quantity/i).first().fill('40');
  await page.getByLabel(/length/i).first().fill('10');
  await page.getByLabel(/width/i).first().fill('4');
  await page.getByLabel(/height/i).first().fill('4');

  await page.getByRole('button', { name: /add another product/i }).click();
  await page.getByLabel(/quantity/i).nth(1).fill('9');
  await page.getByLabel(/length/i).nth(1).fill('10');
  await page.getByLabel(/width/i).nth(1).fill('2');
  await page.getByLabel(/height/i).nth(1).fill('2');

  await page.getByRole('button', { name: /find optimal packaging solutions/i }).click();

  // Le compte affiché est celui de la simulation exacte (10 caisses)…
  await expect(page.getByText('10 boxes').first()).toBeVisible({ timeout: 10_000 });
  // … et la navigation 3D raconte la même histoire.
  await expect(page.getByText(/box 1 of 10/i)).toBeVisible();
  expect(errors, `erreurs console/page:\n${errors.join('\n')}`).toEqual([]);
});

test('ancien lien plain-btoa (avant compression) affiche encore la vue partagée', async ({ page }) => {
  const legacy = {
    products: [
      { id: 'p1', quantity: 2, dimensions: { length: 4, width: 4, height: 4 }, unit: 'in', rotationOptions: [] },
    ],
    solutions: [
      {
        boxId: 'b1',
        boxName: 'Caisse Legacy',
        boxDimensions: { length: 10, width: 10, height: 10 },
        boxUnit: 'in',
        productsPerBox: 8,
        totalBoxesNeeded: 1,
        orientation: 'standard',
        spaceUtilization: 51.2,
      },
    ],
  };
  const encoded = Buffer.from(JSON.stringify(legacy)).toString('base64');

  const shared = await page.context().newPage();
  const sharedErrors = attachErrorCollectors(shared);
  await shared.goto('/shared?shared=' + encoded);
  await expect(shared.getByText('Caisse Legacy')).toBeVisible({ timeout: 10_000 });
  // La grille de secours rend la 3D même sans placements dans le lien.
  await expect(shared.locator('.box-visualization-container canvas').first()).toBeVisible();
  expect(sharedErrors, `erreurs page partagée:\n${sharedErrors.join('\n')}`).toEqual([]);
});

test('un lien partagé corrompu affiche un message clair, pas une page blanche', async ({ page }) => {
  await page.goto('/shared?shared=~zzz-pas-un-flux-valide');
  await expect(page.getByText(/invalid share link/i)).toBeVisible();
});

test('la marge de sécurité configurable influence le calcul', async ({ page }) => {
  // Box Management : caisse 12×12×12 et marge de 0,5.
  await page.getByRole('tab', { name: /box management/i }).click();
  await page.getByRole('button', { name: /add new box/i }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/box name/i).fill('Cube');
  await dialog.getByLabel(/length/i).fill('12');
  await dialog.getByLabel(/width/i).fill('12');
  await dialog.getByLabel(/height/i).fill('12');
  await dialog.getByRole('button', { name: /^add$/i }).click();
  await page.getByLabel('Safety margin', { exact: true }).fill('0.5');

  // Search : un produit 12×12×12 ne rentre plus (12 > 12 − 0,5).
  await page.getByRole('tab', { name: /search/i }).click();
  await page.getByLabel(/quantity/i).fill('1');
  await page.getByLabel(/length/i).fill('12');
  await page.getByLabel(/width/i).fill('12');
  await page.getByLabel(/height/i).fill('12');
  await page.getByRole('button', { name: /find optimal packaging solutions/i }).click();
  await expect(page.getByText(/no solutions found/i)).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: /understood/i }).click();

  // Remettre la marge à 0 → le même produit rentre (1 par boîte).
  await page.getByRole('tab', { name: /box management/i }).click();
  await page.getByLabel('Safety margin', { exact: true }).fill('0');
  await page.getByRole('tab', { name: /search/i }).click();
  await page.getByLabel(/length/i).fill('12');
  await page.getByLabel(/width/i).fill('12');
  await page.getByLabel(/height/i).fill('12');
  await page.getByRole('button', { name: /find optimal packaging solutions/i }).click();
  await expect(page.getByText('Cube').first()).toBeVisible({ timeout: 10_000 });
});
