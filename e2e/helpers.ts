import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { type BrowserContext, test as base, expect, type Page } from '@playwright/test';
import type { run } from 'axe-core';

export { expect };

/** Each test fails on an error in one of its pages, or on a request to another site. `watch`: for the pages of a second device. */
export const test = base.extend<{ watch: (context: BrowserContext) => void }>({
  watch: [async ({ context, baseURL }, use) => {
    const troubles: string[] = [];
    const site = new URL(baseURL as string).host;
    const watch = (device: BrowserContext) => device.on('page', (page) => {
      page.on('pageerror', (error) => troubles.push(error.message));
      page.on('console', (message) => message.type() === 'error' && troubles.push(message.text()));
      page.on('request', (request) => {
        const { protocol, host } = new URL(request.url());
        if (protocol.startsWith('http') && host !== site) troubles.push(`request to ${host}`);
      });
    });
    watch(context);
    await use(watch);
    expect(troubles).toEqual([]);
  }, { auto: true }],
});

/** From the first visit to the answer. */
export const findBox = async (page: Page): Promise<void> => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Find my box' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('60×40×40');
};

/** Nothing sticks out on the sides, whatever is on the screen. */
export const expectNoSidewaysScroll = async (page: Page, where = 'the page'): Promise<void> => {
  const sticking = await page.evaluate(() => {
    const { clientWidth, scrollWidth } = document.documentElement;
    if (scrollWidth <= clientWidth) return [];
    return [...document.body.querySelectorAll('*')].filter((element) => element.getBoundingClientRect().right > clientWidth + 1).slice(-4).map((element) => element.outerHTML.slice(0, 120));
  });
  expect.soft(sticking, `${where} scrolls sideways`).toEqual([]);
};

/** In a white frame, words and what has edges start and end on the same lines. A few pixels off is a mistake, not a choice. */
export const expectAligned = async (page: Page, where: string): Promise<void> => {
  const crooked = await page.evaluate(() => {
    const margin = window.innerWidth > 720 ? 21 : 17;
    const isOff = (gap: number) => Math.abs(gap) > 1 && Math.abs(gap) < 10;
    const hasEdges = (element: Element) => {
      const { borderBottomWidth, backgroundColor } = getComputedStyle(element);
      return element.role === 'switch' || borderBottomWidth !== '0px' || backgroundColor !== 'rgba(0, 0, 0, 0)';
    };
    // Words side by side at the foot of a page are on the same line.
    const lineOf = (element: Element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return range.getClientRects()[0].bottom;
    };
    const uneven = [...document.querySelectorAll('footer > :not(:first-child)')].filter((element) => {
      const gap = Math.abs(lineOf(element) - lineOf(element.previousElementSibling as Element));
      return gap > 1 && gap < 16; // more than that is the next line
    });
    return uneven.map((element) => element.outerHTML.slice(0, 120)).concat([...document.querySelectorAll('section')].flatMap((frame) => {
      if (getComputedStyle(frame).borderLeftWidth === '0px') return []; // a bar, from side to side
      const { left, right } = frame.getBoundingClientRect();
      const boxes = [...frame.querySelectorAll('a, button, input, select, textarea, label > span')].filter((element) => {
        const box = element.getBoundingClientRect();
        return box.width > 4 && hasEdges(element) && (isOff(box.left - left - margin) || isOff(right - margin - box.right));
      });
      // The words start on that line too, unless they are inside a button or a field.
      const isInside = (element: Element | null): boolean =>
        element !== null && element !== frame && ((hasEdges(element) && element.getBoundingClientRect().left > left + 4) || isInside(element.parentElement));
      const words = [...frame.querySelectorAll('*')].filter((element) => {
        const text = [...element.childNodes].find((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
        if (!text || isInside(element)) return false;
        const range = document.createRange();
        range.selectNodeContents(text);
        const [line] = range.getClientRects();
        return line !== undefined && line.width > 4 && isOff(line.left - left - margin);
      });
      return [...boxes, ...words].map((element) => element.outerHTML.slice(0, 120));
    }));
  });
  expect.soft(crooked, `${where}: not on the lines of its frame`).toEqual([]);
};

const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

/** Checks the page with the usual accessibility rules (WCAG 2.2, levels A and AA). */
export const expectAccessible = async (page: Page, where: string): Promise<void> => {
  // In a window as tall as the page: the bar at the bottom covers nothing, and nothing is taken for too small a target.
  const size = page.viewportSize();
  if (size) await page.setViewportSize({ width: size.width, height: Math.max(size.height, await page.evaluate(() => document.documentElement.scrollHeight)) });
  await page.evaluate(axe);
  const problems = await page.evaluate(async () => {
    const { axe: checker } = window as unknown as { axe: { run: typeof run } };
    const { violations } = await checker.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] });
    return violations.map(({ id, nodes }) => `${id}: ${nodes.slice(0, 3).map(({ html }) => html.slice(0, 140)).join(' | ')}`);
  });
  expect.soft(problems, where).toEqual([]);
  if (size) await page.setViewportSize(size);
};
