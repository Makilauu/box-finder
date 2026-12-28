// Makes every icon of the app from public/icon.svg: node scripts/make-icons.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const PUBLIC = new URL('../public/', import.meta.url);
const svg = readFileSync(new URL('icon.svg', PUBLIC), 'utf8');
const drawing = svg.replace(/<title>.*?<\/title>|<rect[^>]*>/gs, '');
const background = /<rect[^>]*fill="([^"]+)"/.exec(svg)[1];

const browser = await chromium.launch();
/** A square PNG. `share`: how much of it the drawing takes when the background goes to the edges. */
const png = async (size, share) => {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  const picture = share === undefined ? svg : drawing;
  await page.setContent(`<style>
    body { margin: 0; height: 100vh; display: grid; place-items: center; background: ${share === undefined ? 'transparent' : background} }
    svg { width: ${(share ?? 1) * 100}vw; height: auto; display: block }
  </style>${picture}`);
  const image = await page.screenshot({ omitBackground: true });
  await page.close();
  return image;
};
const save = (name, content) => writeFileSync(new URL(name, PUBLIC), content);

save('app-icon-192.png', await png(192));
save('app-icon-512.png', await png(512));
// Android cuts it in a circle or a drop: the drawing stays in the middle.
save('app-icon-maskable-512.png', await png(512, 0.82));
// iPhones round the corners themselves.
save('touch-icon.png', await png(180, 1));

// An .ico file is a small table followed by the images.
const sizes = [16, 32, 48];
const images = [];
for (const size of sizes) images.push(await png(size));
const table = Buffer.alloc(6 + 16 * sizes.length);
table.writeUInt16LE(1, 2);
table.writeUInt16LE(sizes.length, 4);
let offset = table.length;
images.forEach((image, i) => {
  const at = 6 + 16 * i;
  table.writeUInt8(sizes[i], at);
  table.writeUInt8(sizes[i], at + 1);
  table.writeUInt16LE(1, at + 4);
  table.writeUInt16LE(32, at + 6);
  table.writeUInt32LE(image.length, at + 8);
  table.writeUInt32LE(offset, at + 12);
  offset += image.length;
});
save('favicon.ico', Buffer.concat([table, ...images]));
await browser.close();
