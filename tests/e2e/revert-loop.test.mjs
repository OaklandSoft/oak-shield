// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: the background guard sends a tab back after a tab-under, but a page that repeats the
// trick on its own each time it loads must not be sent back again and again (an endless reload
// loop). A user who clicks again is still protected each time. The page-level guard is removed and
// the browser's popup blocker is off, so the background guard alone decides (raw CDP, see cdp.mjs).
import { test, before, after, afterEach } from 'node:test';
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
let pageId;

before(async () => {
  lab = await startLab();
  browser = await launchRaw(findChromium(), join(root, 'extension'), ['--disable-popup-blocking']);
  sw = await browser.serviceWorker();
  const end = Date.now() + 10000;
  while ((await sw.evaluate('chrome.scripting.getRegisteredContentScripts().then((s) => s.length)')) === 0) {
    if (Date.now() > end) throw new Error('registration never happened');
    await sleep(100);
  }
  await sleep(1500);
  // Only the registered scripts go (the page guard); the click recorder is in the manifest and stays.
  await sw.evaluate('chrome.scripting.unregisterContentScripts().then(() => true)');
  await sleep(500);
  page = await browser.firstPage();
  pageId = (await page.send('Target.getTargetInfo')).result.targetInfo.targetId;
});

after(async () => {
  sw?.close();
  page?.close();
  await browser?.close();
  lab?.server.closeAllConnections();
  lab?.server.close();
});

// Leave only the test tab open between tests.
afterEach(async () => {
  for (const t of (await browser.list()).filter((x) => x.type === 'page' && x.id !== pageId)) await browser.closeTarget(t.id);
  await sleep(300);
});

const history = async () => (await page.send('Page.getNavigationHistory')).result;

test('a page that repeats a tab-under on its own is sent back once, not reloaded in a loop', { timeout: 30000 }, async () => {
  const before = (await history()).entries.length;
  await page.send('Page.navigate', { url: `${lab.same}/tab-under.html?auto=1` });
  await sleep(1500);
  const settled = (await history()).entries.length;
  await sleep(2500);
  const h = await history();
  // The page, the ad, the page again and the ad: a handful of entries. In a loop it keeps adding
  // entries and leaves one empty popup per round.
  assert.ok(h.entries.length - before <= 4, `${h.entries.length - before} history entries`);
  assert.equal(h.entries.length, settled, 'the tab kept navigating');
  const popups = (await browser.list()).filter((x) => x.type === 'page' && x.id !== pageId);
  assert.ok(popups.length <= 2, `${popups.length} popups left`);
});

test('a user who clicks again is sent back again', { timeout: 30000 }, async () => {
  await page.send('Page.navigate', { url: `${lab.same}/tab-under.html` });
  await sleep(1200);
  for (let i = 1; i <= 2; i++) {
    await clickCenter(page, '#go');
    await sleep(2500);
    const url = await page.evaluate('location.href');
    assert.ok(url.endsWith('/tab-under.html'), `click ${i}: the tab ended on ${url}`);
  }
});
