// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// Renders the OakShield logo (assets/logo/oak-a-verde-hoja.svg) to the PNG icons the extension uses:
//   extension/icons/icon-{16,32,48,128}.png          store / extensions page
//   extension/icons/state/{smart,strict,ask,off}-{16,32}.png  toolbar state (green / amber / purple / grey)
//   extension/icons/state/{smart,strict,ask,off}-64.png       popup header logo (follows the site mode)
import { chromium } from 'playwright-core';
import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { findChromium } from './find-chromium.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const master = await readFile(join(root, 'assets/logo/oak-a-verde-hoja.svg'), 'utf8');

const PALETTES = {
  smart: null, // master colours
  strict: { '#22C55E': '#FBBF24', '#166534': '#B45309', '#052E16': '#451A03', '#16A34A': '#D97706' },
  ask: { '#22C55E': '#A78BFA', '#166534': '#6D28D9', '#052E16': '#2E1065', '#16A34A': '#7C3AED' },
  off: { '#22C55E': '#9CA3AF', '#166534': '#4B5563', '#052E16': '#1F2937', '#16A34A': '#6B7280' },
};

function recolor(svg, palette) {
  if (!palette) return svg;
  let out = svg;
  for (const [from, to] of Object.entries(palette)) out = out.split(from).join(to);
  return out;
}

const browser = await chromium.launch({ executablePath: findChromium(), headless: true });
const page = await browser.newPage();

async function render(svg, size, outPath) {
  await page.setViewportSize({ width: size, height: size });
  const sized = svg.replace('<svg ', `<svg width="${size}" height="${size}" `);
  await page.setContent(`<!DOCTYPE html><html><body style="margin:0;background:transparent">${sized}</body></html>`);
  await page.screenshot({ path: outPath, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}

await mkdir(join(root, 'extension/icons/state'), { recursive: true });
for (const size of [16, 32, 48, 128]) {
  await render(master, size, join(root, `extension/icons/icon-${size}.png`));
}
for (const [state, palette] of Object.entries(PALETTES)) {
  for (const size of [16, 32, 64]) {
    await render(recolor(master, palette), size, join(root, `extension/icons/state/${state}-${size}.png`));
  }
}
await browser.close();
console.log('Icons written to extension/icons');
