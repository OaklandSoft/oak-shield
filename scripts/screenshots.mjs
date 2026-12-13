// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// Renders the README screenshots into docs/images/ (npm run screenshots).
// Uses the e2e harness (temporary profile, no real DNS). The demo site is served by Playwright
// under a reserved .example domain, so no real site is ever contacted or shown.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { launch, waitFor, waitNotice, sleep } from '../tests/e2e/harness.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'docs', 'images');
const SITE = 'https://free-movies-hd.example';
const AD = 'https://win-a-prize.example/claim';
const DEMO_BLOCKED = 'https://secure-paypa1-login.example/verify-account';

const DEMO_PAGE = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Free Movies HD</title><style>
body{margin:0;background:#0f1115;color:#e5e7eb;font:15px system-ui,Segoe UI,sans-serif}
header{display:flex;align-items:center;gap:28px;padding:16px 32px;background:#16191f;border-bottom:1px solid #262a33}
.logo{font-weight:800;font-size:20px;color:#f43f5e}nav a{color:#9ca3af;margin-right:18px;text-decoration:none}
main{max-width:980px;margin:28px auto;padding:0 24px}h1{font-size:22px;margin:0 0 14px}
.player{position:relative;aspect-ratio:16/9;border-radius:10px;background:linear-gradient(135deg,#1f2937,#111827);display:grid;place-items:center}
#play{width:84px;height:84px;border-radius:50%;border:0;background:#f43f5e;color:#fff;font-size:34px;cursor:pointer}
.meta{color:#9ca3af;margin-top:12px}
</style></head><body><header><span class="logo">FreeMovies HD</span><nav><a href="#">Movies</a><a href="#">Series</a><a href="#">Anime</a></nav></header>
<main><h1>The Lost Kingdom (2026)</h1><div class="player"><button id="play" aria-label="Play">▶</button></div>
<p class="meta">HD · 2h 04m · Adventure</p></main>
<script>document.getElementById('play').addEventListener('click', () => { window.open('${AD}'); });</script></body></html>`;

async function hiDpi(page, width, height) {
  await page.setViewportSize({ width, height });
}

// Captures the viewport at twice the pixel density for sharper images. Uses CDP directly:
// Playwright's own screenshots keep the context's 1x density.
async function shot(page, file) {
  const { width, height } = page.viewportSize();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: false });
  await sleep(300);
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  await cdp.detach();
  await writeFile(join(out, file), Buffer.from(data, 'base64'));
}

await mkdir(out, { recursive: true });
const h = await launch();
try {
  await h.context.route(`${SITE}/**`, (route) => route.fulfill({ contentType: 'text/html', body: DEMO_PAGE }));
  const ext = (path) => new URL(path, h.sw.url()).href;

  // 1. On-page notice after a real click on a "Play" button that tries to open an ad.
  const site = await h.context.newPage();
  await hiDpi(site, 1280, 720);
  await site.goto(`${SITE}/watch/the-lost-kingdom`);
  await site.waitForLoadState('load');
  await sleep(300);
  const box = await site.locator('#play').boundingBox();
  await site.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await waitNotice(site);
  await sleep(700); // let the notice finish its entrance
  await shot(site, 'notice.png');
  for (const p of h.context.pages()) if (p !== site && p.url().startsWith(AD)) await p.close();

  // 2. Toolbar popup for that site (the popup acts on the active tab).
  const popup = await h.context.newPage();
  await hiDpi(popup, 380, 640);
  await popup.goto(ext('/popup/popup.html'));
  await site.bringToFront();
  await popup.reload();
  await popup.locator('#main').waitFor({ state: 'visible', timeout: 5000 });
  await sleep(300);
  // Crop to the popup's own size, as the browser shows it.
  const size = await popup.evaluate(() => {
    const r = document.body.getBoundingClientRect();
    const m = parseFloat(getComputedStyle(document.body).marginRight) || 0;
    return { w: Math.ceil(r.right + m), h: Math.ceil(r.bottom + (parseFloat(getComputedStyle(document.body).marginBottom) || 0)) };
  });
  await hiDpi(popup, size.w, size.h);
  await shot(popup, 'popup.png');
  await popup.close();

  // 3. Warning page of the malware & phishing list, with a demonstration address.
  const blocked = await h.context.newPage();
  await hiDpi(blocked, 1100, 760);
  await blocked.goto(ext('/blocked/blocked.html?list=malware'));
  await blocked.locator('#box').waitFor({ state: 'visible', timeout: 5000 });
  await blocked.evaluate((url) => {
    const host = new URL(url).host;
    document.getElementById('lead').textContent = chrome.i18n.getMessage('blockedLead', [host]);
    document.getElementById('url').textContent = url;
    document.getElementById('url').hidden = false;
    document.getElementById('continue').hidden = false;
    document.activeElement?.blur();
  }, DEMO_BLOCKED);
  await sleep(300);
  await shot(blocked, 'blocked.png');
  await blocked.close();

  // 4. Settings page, Protection section (block lists, anti-malware, anti-phishing...).
  const options = await h.context.newPage();
  await hiDpi(options, 1100, 820);
  await options.goto(ext('/options/options.html'));
  await options.waitForLoadState('load');
  await waitFor(async () => (await options.locator('#protection-body').innerText()).length > 100);
  await options.evaluate(() => {
    const top = document.getElementById('protection').getBoundingClientRect().top + window.scrollY - 24;
    window.scrollTo(0, top);
  });
  await sleep(500);
  await shot(options, 'options.png');
  await options.close();

  console.log('Screenshots written to docs/images');
} finally {
  await h.close();
}
