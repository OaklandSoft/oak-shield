// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: safe browsing center (phase 8), a tab of the settings since 1.3.0.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { launch, waitFor } from './harness.mjs';

let h;
let url;
before(async () => {
  h = await launch();
  url = new URL('/options/options.html#center', h.sw.url()).href;
  // Clipboard is read back from a lab page (permissions cannot be granted to an extension origin).
  await h.context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: h.lab.same });
});
after(async () => { await h?.close(); });
beforeEach(async () => { await h.storage(() => chrome.storage.local.clear()); });

async function openCenter() {
  const page = await h.context.newPage();
  await page.goto(url);
  await page.waitForSelector('#checks li');
  return page;
}

test('center: status, DNS guide for both browsers, copy and open buttons', { timeout: 30000 }, async () => {
  const page = await openCenter();
  assert.match(await page.title(), /Safe browsing center$/);
  assert.equal(await page.locator('#center').isVisible(), true);
  assert.equal(await page.evaluate(() => document.getElementById('center').textContent.includes('__MSG_')), false);
  // Plain Chromium is neither Brave nor Edge: the page says so and shows the Brave guide.
  assert.match(await page.locator('#detected').textContent(), /pick yours/);
  assert.equal(await page.locator('#tab-brave').getAttribute('aria-selected'), 'true');
  assert.match(await page.locator('#dns-steps').textContent(), /brave:\/\/settings\/security/);
  await page.click('#tab-edge');
  assert.match(await page.locator('#dns-steps').textContent(), /edge:\/\/settings\/privacy/);
  assert.match(await page.locator('#recs').textContent(), /SmartScreen/);

  const lab = await h.context.newPage();
  await lab.goto(`${h.lab.same}/login.html`);
  const clip = () => lab.evaluate(() => navigator.clipboard.readText());
  for (const [id, text] of [['dns-adguard', 'https://dns.adguard-dns.com/dns-query'], ['dns-quad9', 'https://dns.quad9.net/dns-query']]) {
    await page.bringToFront();
    await page.click(`button[data-copy="${id}"]`);
    await page.locator('#copied').waitFor({ state: 'visible', timeout: 3000 });
    await waitFor(async () => (await clip()) === text, 3000);
  }
  await lab.close();

  const opened = h.context.waitForEvent('page');
  await page.click('#dns-open');
  const settings = await opened;
  await waitFor(() => settings.url().startsWith('chrome://settings'), 5000);
  await settings.close();

  // All protections on by default; no PIN; DNS cannot be checked.
  const marks = await page.locator('#checks li').evaluateAll((lis) => lis.map((l) => l.className));
  assert.deepEqual(marks, ['ok', 'ok', 'ok', 'ok', 'info', 'info']);
  await page.close();
});

test('center: turned-off protections show as warnings', { timeout: 30000 }, async () => {
  await h.storage(() => chrome.storage.local.set({ toggles: { httpsUpgrade: false, listAds: false } }));
  const page = await openCenter();
  const items = await page.locator('#checks li').evaluateAll((lis) => lis.map((l) => [l.className, l.textContent]));
  assert.equal(items[0][0], 'warn');
  assert.match(items[0][1], /Some block lists are off/);
  assert.equal(items[3][0], 'warn');
  assert.match(items[3][1], /HTTPS upgrade is off/);
  await page.close();
});

test('center: a tab of the settings; its old address forwards to it', { timeout: 30000 }, async () => {
  const page = await h.context.newPage();
  await page.goto(new URL('/options/options.html', h.sw.url()).href);
  await page.click('#nav a[href="#center"]');
  await page.locator('#center').waitFor({ state: 'visible', timeout: 5000 });
  assert.ok(page.url().endsWith('/options/options.html#center'), page.url());

  await page.goto(new URL('/center/center.html', h.sw.url()).href);
  await page.waitForURL(/\/options\/options\.html#center$/);
  await page.locator('#checks li').first().waitFor({ state: 'visible', timeout: 5000 });
  await page.close();
});
