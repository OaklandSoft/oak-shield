// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// Backstop: with the page-level guard removed entirely, the background tab guard alone must still
// close page-opened popups, and the opener page must stay responsive. Uses raw CDP (see cdp.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startLab } from '../lab/server.mjs';
import { findChromium } from '../../scripts/find-chromium.mjs';
import { launchRaw, clickCenter } from './cdp.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let lab;
let browser;
let sw;
let page;

before(async () => {
  lab = await startLab();
  browser = await launchRaw(findChromium(), join(root, 'extension'));
  sw = await browser.serviceWorker();
  // Wait for install-time registration, then remove the page-level guard.
  const end = Date.now() + 10000;
  while ((await sw.evaluate('chrome.scripting.getRegisteredContentScripts().then((s) => s.length)')) === 0) {
    if (Date.now() > end) throw new Error('registration never happened');
    await sleep(100);
  }
  // onInstalled and onStartup can both fire on a fresh profile; let both syncs finish first.
  await sleep(1500);
  await sw.evaluate('chrome.scripting.unregisterContentScripts().then(() => true)');
  await sleep(500);
  assert.equal(await sw.evaluate('chrome.scripting.getRegisteredContentScripts().then((s) => s.length)'), 0);
  page = await browser.firstPage();
});

after(async () => {
  sw?.close();
  page?.close();
  await browser?.close();
  lab?.server.closeAllConnections();
  lab?.server.close();
});

for (const name of ['doc-listener.html', 'iframe-trick.html', 'synthetic-anchor.html', 'overlay-div.html', 'doc-open.html']) {
  test(`background guard alone closes the popup: ${name}`, { timeout: 20000 }, async () => {
    await page.send('Page.navigate', { url: `${lab.same}/${name}` });
    await sleep(1200);
    assert.equal(await page.evaluate('Node.prototype.appendChild.length'), 1, 'page-level guard must be absent');
    await clickCenter(page, '#go');
    await sleep(2000);
    const pages = (await browser.list()).filter((t) => t.type === 'page').map((t) => t.url);
    assert.deepEqual(pages.filter((u) => u.includes('/ad.html')), [], `ad still open: ${pages}`);
    assert.equal(await page.evaluate('1 + 1'), 2, 'opener page must stay responsive');
  });
}

test('background guard alone sends the tab back after an invisible-layer redirect', { timeout: 20000 }, async () => {
  await page.send('Page.navigate', { url: `${lab.same}/redirect-overlay.html` });
  await sleep(1200);
  await clickCenter(page, '#go');
  await sleep(2500);
  const url = await page.evaluate('location.href');
  assert.ok(url.endsWith('/redirect-overlay.html'), `tab ended on ${url}`);
});

test('popup-redirect trick is caught even when the extension was asleep at the click', { timeout: 40000 }, async () => {
  for (let i = 0; i < 3; i++) {
    await page.send('Page.navigate', { url: `${lab.same}/popup-redirect-script.html` });
    await sleep(1200);
    await browser.stopWorker();
    await clickCenter(page, '#go');
    await sleep(3000);
    const pages = (await browser.list()).filter((t) => t.type === 'page');
    for (const t of pages.filter((p) => p.url.includes('/ad.html') || p.url.includes('/go-redirect.html'))) await browser.closeTarget(t.id);
    assert.deepEqual(pages.map((p) => p.url).filter((u) => u.includes('/ad.html')), [], `run ${i + 1}: ad survived`);
  }
});