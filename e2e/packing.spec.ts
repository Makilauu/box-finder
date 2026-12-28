import type { Locator } from '@playwright/test';
import { decodeQR } from 'qr/decode.js';
import { expect, findBox, test } from './helpers.ts';

/** Reads the code the way a phone would: from its squares. */
const scan = async (code: Locator): Promise<string> => {
  const { side, data } = await code.evaluate((svg) => {
    const { x, y, width } = (svg as unknown as SVGSVGElement).viewBox.baseVal;
    const square = 6; // pixels
    const canvas = document.createElement('canvas');
    canvas.width = width * square;
    canvas.height = width * square;
    const context = canvas.getContext('2d') as CanvasRenderingContext2D;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(square, 0, 0, square, -x * square, -y * square);
    context.fillStyle = '#000';
    context.fill(new Path2D(svg.querySelector('path')?.getAttribute('d') ?? ''));
    return { side: canvas.width, data: [...context.getImageData(0, 0, canvas.width, canvas.height).data] };
  });
  return decodeQR({ width: side, height: side, data: Uint8Array.from(data) });
};

test('step by step, forwards, backwards and with the keyboard', async ({ page }) => {
  await findBox(page);
  await page.getByRole('link', { name: 'Start here' }).click();
  await expect(page.getByText('4×').first()).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Step 2 of 4').first()).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('Step 3 of 4').first()).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await page.getByRole('button', { name: 'Previous step' }).click();
  await expect(page.getByText('Step 1 of 4').first()).toBeVisible();
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('17 items in the box.', { exact: false }).first()).toBeVisible();
});

test('played from start to end, it finishes on "all packed"', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T10:00:00') });
  await findBox(page);
  await page.goto('/#packing');
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  for (let i = 0; i < 40; i++) await page.clock.runFor(500);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('All packed');
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });

  test('a finger that goes sideways turns the box, one that goes up scrolls the page', async ({ page }) => {
    await findBox(page);
    await page.goto('/#packing');
    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();
    await page.waitForTimeout(800);
    const { x, y, width, height } = await canvas.boundingBox() as { x: number; y: number; width: number; height: number };
    const screen = await page.context().newCDPSession(page);
    /** From the middle of the box, in ten small moves. */
    const swipe = async (aside: number, down: number) => {
      const finger = (part: number) => [{ x: x + width / 2 + aside * part, y: y + height / 2 + down * part }];
      await screen.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: finger(0) });
      for (let i = 1; i <= 10; i++) await screen.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: finger(i / 10) });
      await screen.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(800);
    };
    const scrolled = () => page.evaluate(() => window.scrollY);

    const before = await canvas.screenshot();
    await swipe(120, 0);
    expect(Buffer.compare(before, await canvas.screenshot())).not.toBe(0);
    expect(await scrolled()).toBe(0);
    await swipe(0, -150);
    expect(await scrolled()).toBeGreaterThan(50);
  });
});

test('without 3D, the same steps with a flat drawing', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await findBox(page);
  await page.goto('/#packing');
  await expect(page.getByText(/cannot show the box in 3D/)).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Step 2 of 4').first()).toBeVisible();
});

test('the code to scan opens the same steps, without the seller’s menu', async ({ page }) => {
  await findBox(page);
  const link = await scan(page.getByRole('img', { name: 'Scan it to pack step by step' }));
  expect(link).toContain('/shared#p1');
  await page.goto('about:blank');
  await page.goto(link);
  await expect(page.getByText('Step 1 of 4').first()).toBeVisible();
  await expect(page.getByRole('navigation')).toHaveCount(0);
});

test('the label prints alone, in black and white', async ({ page }) => {
  await findBox(page);
  await page.goto('/#label');
  await expect(page.getByRole('article')).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('button', { name: 'Print' })).toBeHidden();
  await expect(page.getByRole('banner')).toBeHidden();
  await expect(page.getByRole('article')).toBeVisible();
  // A label printer has one ink: a colour, or a grey, would come out as dots.
  const colours = await page.getByRole('article').evaluate((label) => {
    const paints = [...label.querySelectorAll('*')].flatMap((element) => {
      const { color, backgroundColor, fill, stroke } = getComputedStyle(element);
      return element instanceof SVGElement ? [fill, stroke] : [color, backgroundColor];
    });
    return [...new Set(paints)].filter((paint) => paint.startsWith('rgb(')); // rgba(0, 0, 0, 0) is no paint at all
  });
  expect(colours.sort()).toEqual(['rgb(0, 0, 0)', 'rgb(255, 255, 255)']);
});
