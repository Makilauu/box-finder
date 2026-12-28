import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, expectAccessible, expectAligned, expectNoSidewaysScroll, test } from './helpers.ts';

const SCREENS = ['order', 'box', 'packing', 'label', 'offer', 'offers', 'boxes'] as const;
const FIND = { en: 'Find my box', fr: 'Trouver ma boîte' };
const SEE = { en: 'See the page', fr: 'Voir la page' };
const CHOOSE = { en: 'Choose this box', fr: 'Choisir cette boîte' };

const expectGood = async (page: Page, where: string): Promise<void> => {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expectNoSidewaysScroll(page, where);
  await expectAligned(page, where);
  await expectAccessible(page, where);
};

for (const language of ['en', 'fr'] as const) {
  for (const [name, viewport] of Object.entries({ computer: { width: 1366, height: 640 }, phone: { width: 390, height: 664 }, 'small phone': { width: 320, height: 568 } })) {
    test(`every screen in ${language} on a ${name}: nothing sticks out, all is aligned, and everyone can use it`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.addInitScript((chosen) => localStorage.setItem('killian_settings', JSON.stringify({ language: chosen })), language);
      await page.goto('/');
      await page.getByRole('button', { name: FIND[language] }).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('60×40×40');
      for (const screen of SCREENS) {
        await page.goto(`/#${screen}`);
        await expectGood(page, `${screen}, ${language}, ${name}`);
      }
      // The page of the client, before and after the choice.
      await page.goto('/#offer');
      const link = page.getByRole('link', { name: SEE[language] });
      await expect(link).toHaveAttribute('href', /#o1/);
      await page.goto(await link.getAttribute('href') as string);
      await expectGood(page, `page of the client, ${language}, ${name}`);
      await page.getByText(CHOOSE[language]).first().click();
      await expectGood(page, `answer of the client, ${language}, ${name}`);
    });
  }
}

test('every size of link sent by version 1 still opens', async ({ page }) => {
  const links = JSON.parse(readFileSync(new URL('../src/links/version1.fixture.json', import.meta.url), 'utf8')) as Record<string, string>;
  for (const [name, shared] of Object.entries(links)) {
    await page.goto(`/shared?shared=${encodeURIComponent(shared)}`);
    await expect(page.getByRole('heading', { level: 1 }), name).toBeVisible();
    await expect(page.getByText(/Link cut short|Nothing here/)).toHaveCount(0);
  }
});
