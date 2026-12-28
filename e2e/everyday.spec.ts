import { expect, findBox, test } from './helpers.ts';

test('what one types is still there after a reload, in the language chosen', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Clear this example' }).click();
  await page.getByLabel('Name of product 1').fill('Lampe');
  await page.getByLabel('Length, Lampe').fill('30,5');
  await page.getByRole('button', { name: 'Français' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await page.reload();
  await expect(page.getByLabel('Nom du produit 1')).toHaveValue('Lampe');
  await expect(page.getByLabel('Longueur, Lampe')).toHaveValue('30,5');
});

test('Enter looks for the box, and says what is missing', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Height, Hose kit').fill('');
  await page.getByLabel('Height, Hose kit').press('Enter');
  await expect(page.getByText('Hose kit: the height is missing.')).toBeVisible();
  await expect(page.getByLabel('Height, Hose kit')).toBeFocused();
  await page.keyboard.type('10');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('60×40×40');
});

test('sizes pasted together fill the three fields', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.evaluate(() => navigator.clipboard.writeText('30 x 20 x 10,5'));
  await page.getByLabel('Length, Valve body').focus();
  await page.keyboard.press('ControlOrMeta+V');
  await expect(page.getByLabel('Length, Valve body')).toHaveValue('30');
  await expect(page.getByLabel('Width, Valve body')).toHaveValue('20');
  await expect(page.getByLabel('Height, Valve body')).toHaveValue('10,5');
});

test('Back goes from screen to screen and stays in the app', async ({ page }) => {
  await findBox(page);
  await page.getByRole('link', { name: 'Packing', exact: true }).click();
  await expect(page.getByText('Step 1 of 4').first()).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('60×40×40');
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Find my box' })).toBeVisible();
});

test('a list of boxes comes in from a file, with an account of each line, and can be undone', async ({ page }) => {
  await page.goto('/#boxes');
  await page.getByRole('button', { name: 'Import' }).click();
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles({
    name: 'boxes.csv', mimeType: 'text/csv',
    buffer: Buffer.from('Reference;Length;Width;Height;Unit;Price\nP1;600;400;400;mm;3,90\nP2;40;30;abc;cm;1,20\n'),
  });
  await expect(page.getByText('Line 3 (P2): the height cannot be read: abc.')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: /^Add/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('1 box');
  await page.getByRole('button', { name: 'Undo' }).first().click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('5 boxes');
});

for (const [name, viewport] of Object.entries({ computer: { width: 1366, height: 768 }, tablet: { width: 722, height: 700 }, phone: { width: 402, height: 740 }, 'small phone': { width: 320, height: 568 } })) {
  test(`on a ${name}, a message with Undo covers neither the menu nor the main button`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    const message = page.getByRole('status').getByText('Undo');
    for (const product of ['Valve body', 'Filter cartridge']) await page.getByRole('button', { name: `Remove ${product}` }).click();
    await expect(message.last()).toBeVisible();
    for (const place of ['top', 'end']) {
      await page.evaluate((where) => window.scrollTo(0, where === 'top' ? 0 : document.documentElement.scrollHeight), place);
      const covered = await page.getByRole('button', { name: 'Find my box' }).evaluate((button) => {
        const a = button.getBoundingClientRect();
        return [...document.querySelectorAll('[role=status] > div')].map((element) => element.getBoundingClientRect())
          .some((b) => b.width > 0 && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom);
      });
      expect(covered, `the main button, at the ${place} of the page`).toBe(false);
    }

    await page.goto('/#boxes');
    for (const [side, size] of [['Length', '50'], ['Width', '40'], ['Height', '30']]) await page.getByRole('textbox', { name: side, exact: true }).fill(size);
    await page.getByRole('button', { name: 'Save this box' }).click();
    await expect(message.last()).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    // Long before the message leaves by itself.
    const header = await page.locator('header').boundingBox();
    const said = await page.getByRole('status').locator('> div').last().boundingBox();
    expect(said?.y).toBeGreaterThanOrEqual(header?.height ?? Infinity);
    if (viewport.width <= 720) await page.getByRole('button', { name: 'Menu' }).click({ timeout: 2000 });
    for (const link of ['Order', 'Offer', 'My boxes']) await page.getByRole('navigation').getByRole('link', { name: link, exact: true }).click({ trial: true, timeout: 2000 });
    await page.getByRole('navigation').getByRole('link', { name: 'Order', exact: true }).click({ timeout: 2000 });
    await expect(page.getByRole('button', { name: 'Find my box' })).toBeVisible();
  });
}

test('the boxes saved by the version before are still there', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('killian_box_database', JSON.stringify([
      { id: 'a', name: 'My old box', dimensions: { length: 24, width: 16, height: 16 }, unit: 'in', visible: true, isDefault: false },
    ]));
  });
  await page.goto('/#boxes');
  await expect(page.getByText('My old box').first()).toBeVisible();
});

test('a message closed with the keyboard gives the focus back', async ({ page }) => {
  await page.goto('/#boxes');
  await page.getByRole('switch').first().focus();
  await page.getByLabel('Prices in').selectOption('EUR');
  await page.getByRole('switch').first().focus();
  // The messages are the last thing of the page.
  await page.getByRole('status').getByRole('button', { name: 'Close' }).evaluate((button: HTMLElement) => button.focus());
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('switch').first()).toBeFocused();
});
