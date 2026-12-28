// Takes the pictures of the README and the preview shown when the address is
// shared, from the app itself: npm run build, then node scripts/make-images.mjs
// Needs ffmpeg for the animation.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('..', import.meta.url));
const docs = join(root, 'docs');
// The pages come from the build in dist, under the address of the real site: the QR code of a picture leads there.
const site = 'https://boxfinder.borowiec.ch';
const local = 'http://localhost:5055';
mkdirSync(docs, { recursive: true });

const server = spawn(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--port', '5055', '--strictPort'], { cwd: root, stdio: 'ignore' });
for (let tries = 0; !(await fetch(local).then(({ ok }) => ok, () => false)); tries++) {
  if (tries === 40) throw new Error('The server did not start.');
  await new Promise((resolve) => setTimeout(resolve, 250));
}
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

/** A page of the app with the answer to the example order. */
const openApp = async (width, height, options = {}) => {
  const page = await browser.newPage({ viewport: { width, height }, locale: 'en-GB', ...options });
  await page.context().route(`${site}/**`, async (route) => route.fulfill({ response: await route.fetch({ url: route.request().url().replace(site, local) }) }));
  await page.goto(site);
  return page;
};
/** The look has few colours: a palette makes the files three times lighter without a visible change. */
const PALETTE = 'split[a][b];[a]palettegen=max_colors=160:stats_mode=single[p];[b][p]paletteuse=dither=none';
const ffmpeg = (...options) => {
  const { status } = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...options], { stdio: 'inherit' });
  if (status !== 0) throw new Error('ffmpeg failed.');
};
const shoot = async (page, file) => {
  const raw = `${file}.raw.png`;
  await page.mouse.move(0, 0); // nothing under the pointer
  await page.screenshot({ path: raw });
  ffmpeg('-i', raw, '-vf', PALETTE, file);
  rmSync(raw);
};
const findBox = async (page) => {
  await page.getByRole('button', { name: 'Find my box' }).click();
  await page.locator('canvas').waitFor();
  await page.waitForTimeout(800);
};

const pictures = {
  /** 1200 × 630, what messaging apps and social networks show. */
  async preview() {
    const page = await openApp(1200, 630);
    await findBox(page);
    // Only the size, the sentence and the box.
    await page.addStyleTag({ content: `
      header > :not(:first-child), [role=group], main > :not(:nth-child(-n + 2)), main p + p { display: none !important }
      main { grid-template-rows: 1fr !important; align-items: center }
      h1 { font-size: 158px !important }
      main p { font-size: 40px !important; margin-top: 12px !important }
    ` });
    await page.waitForTimeout(600);
    await shoot(page, join(root, 'public', 'preview.png'));
  },
  async order() {
    const page = await openApp(1440, 900);
    await page.waitForTimeout(400);
    await shoot(page, join(docs, 'order.png'));
  },
  async box() {
    const page = await openApp(1440, 900);
    await findBox(page);
    await shoot(page, join(docs, 'box.png'));
  },
  async offer() {
    const page = await openApp(1440, 980);
    await findBox(page);
    await page.goto(`${site}/#offer`);
    await page.getByLabel('Client', { exact: true }).fill('Atelier Moreau');
    await page.getByLabel('Your company').fill('Kraft & Co');
    await page.getByLabel('Answers go to').fill('sales@example.com');
    await page.evaluate(() => {
      document.activeElement.blur();
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(600);
    await shoot(page, join(docs, 'offer.png'));
  },
  /** The packing, played frame by frame: the clock of the page is ours, so no frame is missed however slow the machine. */
  async packing() {
    const page = await openApp(1120, 700);
    await findBox(page);
    await page.clock.install({ time: new Date('2026-01-01T10:00:00') });
    await page.goto(`${site}/#packing`);
    await page.locator('canvas').waitFor();
    await page.waitForTimeout(800);
    await page.clock.pauseAt(new Date('2026-01-01T10:01:00'));
    const frames = mkdtempSync(join(tmpdir(), 'packing-'));
    await page.getByRole('button', { name: 'Play' }).click();
    const FRAME = 80;
    // Until everything is packed, and a moment more to read it.
    for (let i = 0, after = 0; after < 20; i++) {
      await page.clock.runFor(FRAME);
      if (await page.getByRole('button', { name: 'Start again' }).isVisible()) after++;
      await page.screenshot({ path: join(frames, `${String(i).padStart(4, '0')}.png`), clip: { x: 0, y: 82, width: 1120, height: 618 } });
    }
    ffmpeg(
      '-framerate', String(1000 / FRAME), '-i', join(frames, '%04d.png'),
      '-vf', 'scale=900:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle',
      '-loop', '0', join(docs, 'packing.gif'),
    );
    rmSync(frames, { recursive: true });
  },
};

const wanted = process.argv.slice(2);
try {
  for (const [name, take] of Object.entries(pictures)) {
    if (wanted.length === 0 || wanted.includes(name)) await take();
  }
} finally {
  await browser.close();
  server.kill();
}
