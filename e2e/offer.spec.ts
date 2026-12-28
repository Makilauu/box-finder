import type { Page } from '@playwright/test';
import { expect, expectAligned, expectNoSidewaysScroll, findBox, test } from './helpers.ts';

const copied = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

test('from the order to the answer of the client', async ({ page, browser, watch }) => {
  // The seller finds a box and prepares an offer.
  await findBox(page);
  await expect(page.getByText('One box holds all 17 items, 94% full.')).toBeVisible();
  await page.getByRole('link', { name: 'Send to a client' }).first().click();
  await page.getByLabel('Client', { exact: true }).fill('Zoé Marchand');
  await page.getByLabel('Your company').fill('Kraft & Co');
  await page.getByLabel('Answers go to').fill('sales@example.com');
  await page.getByLabel('Price per box, 60×40×40, C-6440').fill('3,75');
  await page.getByRole('button', { name: 'Copy the link' }).click();
  await expect(page.getByText('Link copied. The offer is kept in My offers.')).toBeVisible();
  const link = await copied(page);

  // The client opens the link on a phone. Nothing of the offer is in what the server receives.
  const phone = await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });
  watch(phone);
  const client = await phone.newPage();
  const asked: string[] = [];
  client.on('request', (request) => asked.push(new URL(request.url()).pathname + new URL(request.url()).search));
  await client.goto(link);
  expect(asked[0]).toBe('/shared');
  await expect(client.getByRole('heading', { level: 1 })).toHaveText('Pick your box');
  await expect(client.getByText('Kraft & Co').first()).toBeVisible();
  await expectNoSidewaysScroll(client);
  await client.getByText('Choose this box').first().click();
  await expect(client.getByRole('radio', { name: /^Choose this box, 60×40×40/ })).toBeChecked();
  const email = new URL(await client.getByRole('link', { name: 'Send by email' }).getAttribute('href') as string);
  expect(email.protocol).toBe('mailto:');
  expect(email.pathname).toBe('sales@example.com');
  const body = email.searchParams.get('body') as string;
  expect(body).toContain('60×40×40');
  expect(body).toMatch(/CHF.3\.75/);
  const answer = /https?:\S+#r1\S+/.exec(body)?.[0] as string;
  await phone.close();

  // The seller opens the answer: it is the offer, unchanged, and it is kept.
  await page.goto('about:blank');
  await page.goto(answer);
  await expect(page.getByText(/This is what you offered on/)).toBeVisible();
  await page.setViewportSize({ width: 402, height: 700 });
  await expectAligned(page, 'an answer, on a phone');
  await page.goto('/#offers');
  await expect(page.getByText('Zoé Marchand').first()).toBeVisible();
});

test('an offer being written survives a reload, with the box one was looking at', async ({ page }) => {
  await findBox(page);
  await page.getByRole('button', { name: /^60×50×40/ }).click();
  await page.getByRole('link', { name: 'Send to a client' }).first().click();
  await expect(page.getByRole('switch', { name: /60×50×40/ })).toBeChecked();
  await page.getByLabel('Client', { exact: true }).fill('Zoé Marchand');
  await page.getByLabel('Price per box, 60×50×40, C-6540').fill('4.20');
  await page.getByLabel('Prices in').selectOption('EUR');
  await page.reload();
  await expect(page.getByLabel('Client', { exact: true })).toHaveValue('Zoé Marchand');
  await expect(page.getByLabel('Price per box, 60×50×40, C-6540')).toHaveValue('4.20');
  await page.getByRole('link', { name: 'My boxes', exact: true }).first().click();
  await page.reload();
  await page.getByRole('link', { name: 'Box', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('60×50×40');

  // The next client starts from nothing.
  await page.getByRole('link', { name: 'Order', exact: true }).click();
  await page.getByRole('button', { name: 'Clear this example' }).click();
  await page.getByRole('button', { name: 'Show an example' }).click();
  await page.getByRole('button', { name: 'Find my box' }).click();
  await page.getByRole('link', { name: 'Send to a client' }).first().click();
  await expect(page.getByLabel('Client', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Prices in')).toHaveValue('CHF');
  await expect(page.getByLabel('Price per box, 60×40×40, C-6440')).toHaveValue('3.90');
});

test('the client looks at the packing and finds the answer again as it was', async ({ page }) => {
  await findBox(page);
  await page.goto('/#offer');
  await page.getByRole('button', { name: 'Copy the link' }).click();
  await page.goto(await copied(page));
  await page.getByText('Choose this box').nth(1).click();
  const boxes = page.getByRole('textbox', { name: 'Number of boxes' });
  await boxes.fill('12');
  await page.getByRole('button', { name: /^See how it is packed, 40×40×30/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/step 1 of/);
  await page.getByRole('button', { name: 'Back to the offer' }).click();
  await expect(boxes).toHaveValue('12');
  await expect(page.getByRole('button', { name: /^See how it is packed, 40×40×30/ })).toBeFocused();
});

test('a changed order cannot be sent by mistake', async ({ page }) => {
  await findBox(page);
  await page.goto('/#order');
  await page.getByLabel('Items, Valve body').fill('40');
  await page.getByRole('link', { name: 'Offer', exact: true }).click();
  await expect(page.getByText(/have changed since this was worked out/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy the link' })).toBeDisabled();
});

test('the table for an email holds the prices and the link', async ({ page }) => {
  await findBox(page);
  await page.goto('/#offer');
  await page.getByRole('button', { name: 'Copy the table' }).click();
  await expect(page.getByText(/Table copied/)).toBeVisible();
  const html = await page.evaluate(async () => {
    const [item] = await navigator.clipboard.read();
    return (await item.getType('text/html')).text();
  });
  expect(html).toContain('<table');
  expect(html).toMatch(/60×40×40/);
  expect(html).toMatch(/\/shared#o1/);
});

test('the PDF is made in the browser', async ({ page }) => {
  await findBox(page);
  await page.goto('/#offer');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
});

test('on a phone, with its button to share, fields and actions are as wide as each other', async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 700 });
  await page.addInitScript(() => {
    navigator.share = () => Promise.resolve();
  });
  const edges = async (...names: string[]) => {
    const boxes = await Promise.all(names.map((name) => page.getByLabel(name, { exact: true }).or(page.getByRole('button', { name, exact: true })).or(page.getByRole('link', { name, exact: true })).boundingBox()));
    return boxes.map((box) => box && { left: Math.round(box.x), right: Math.round(box.x + box.width) });
  };
  await page.goto('/');
  const [shipments, gap] = await edges('Number of shipments', 'Gap to leave at the walls, in cm');
  expect(gap).toEqual(shipments);

  await findBox(page);
  await page.goto('/#offer');
  await expect(page.getByRole('button', { name: 'Share' })).toBeVisible();
  const [half, otherHalf, whole] = await edges('See the page', 'Share', 'Copy the link');
  expect(whole).toEqual({ left: half?.left, right: otherHalf?.right });
  expect(await edges('See the table', 'Copy the table', 'Download')).toEqual([half, otherHalf, whole]);
  await page.getByRole('button', { name: 'Copy the link' }).click();
  await expect(page.getByText('Link copied. The offer is kept in My offers.')).toBeVisible();
  await expectAligned(page, 'a link just copied');
});
