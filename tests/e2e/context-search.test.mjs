// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// The browser's own "Search the web for…" / "Search image with…" (context menu) opens the search in
// a new tab that the browser marks as opened by the page. The background tab guard must let that
// through, and still close anything else opened after a right-click. The browser's menu cannot be
// driven here, so the page-level guard is removed (as in backstop.test.mjs) and the lab page opens
// the tab itself after a real right-click: to the background guard it looks the same. Raw CDP.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startLab } from '../lab/server.mjs';
import { findChromium } from '../../scripts/find-chromium.mjs';
import { launchRaw } from './cdp.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let lab;
let browser;
let sw;
let page;

before(async () => {
  lab = await startLab();
  // Chromium's own pop-up blocker is turned off so that only OakShield decides.
  browser = await launchRaw(findChromium(), join(root, 'extension'), ['--disable-popup-blocking']);
  sw = await browser.serviceWorker();
  const end = Date.now() + 10000;
  while ((await sw.evaluate('chrome.scripting.getRegisteredContentScripts().then((s) => s.length)')) === 0) {
    if (Date.now() > end) throw new Error('registration never happened');
    await sleep(100);
  }
  await sleep(1500);
  await sw.evaluate('chrome.scripting.unregisterContentScripts().then(() => true)');
  await sleep(500);
  page = await browser.firstPage();
});

after(async () => {
  sw?.close();
  page?.close();
  await browser?.close();
  lab?.server.closeAllConnections();
  lab?.server.close();
});

const OTHER_TABS = `chrome.tabs.query({}).then((ts) => JSON.stringify(ts
  .map((t) => t.pendingUrl || t.url || '').filter((u) => !u.includes('/context-search.html'))))`;

async function otherTabs() {
  return JSON.parse(await sw.evaluate(OTHER_TABS));
}

async function closeOtherTabs() {
  await sw.evaluate(`chrome.tabs.query({}).then((ts) => Promise.all(ts
    .filter((t) => !(t.pendingUrl || t.url || '').includes('/context-search.html'))
    .map((t) => chrome.tabs.remove(t.id)))).then(() => true)`);
}

// Open the lab page, optionally select its text, then right-click `selector`; the page then opens
// `next` the way the browser's menu would. Returns the tabs left open after that.
async function rightClickThenOpen(selector, next, { select = true } = {}) {
  await page.send('Page.navigate', { url: `${lab.same}/context-search.html` });
  await sleep(1000);
  await closeOtherTabs(); // after the page is loaded, so it is never this tab
  assert.deepEqual(await otherTabs(), []);
  assert.equal(await page.evaluate('Node.prototype.appendChild.length'), 1, 'page-level guard must be absent');
  const selected = await page.evaluate(`(() => {
    window.__next = ${JSON.stringify(next)};
    const s = getSelection();
    s.removeAllRanges();
    if (${select}) {
      const r = document.createRange();
      r.selectNodeContents(document.getElementById('text'));
      s.addRange(r);
    }
    return s.toString();
  })()`);
  if (select) assert.equal(selected, 'oak shield blocker');
  const r = JSON.parse(await page.evaluate(`JSON.stringify(document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect())`));
  const x = r.x + r.width / 2;
  const y = r.y + r.height / 2;
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'right', clickCount: 1 });
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'right', clickCount: 1 });
  await sleep(2500);
  return otherTabs();
}

test('context menu: "Search the web for" the selected text stays open', { timeout: 30000 }, async () => {
  const bing = 'https://www.bing.com/search?q=oak+shield+blocker&form=WSBEDG';
  assert.deepEqual(await rightClickThenOpen('#text', bing), [bing]);
  const google = 'https://www.google.com/search?q=Oak%20Shield%20Blocker';
  assert.deepEqual(await rightClickThenOpen('#text', google), [google]);
});

test('context menu: a search for other text, or another site, is still closed', { timeout: 30000 }, async () => {
  assert.deepEqual(await rightClickThenOpen('#text', 'https://www.bing.com/search?q=casino+bonus'), []);
  assert.deepEqual(await rightClickThenOpen('#text', `${lab.cross}/ad.html`), []);
  assert.deepEqual(await rightClickThenOpen('#text', 'https://www.bing.com/search?q=oak+shield+blocker', { select: false }), []);
});

test('context menu: "Search image with" on a picture stays open, but not without a picture', { timeout: 30000 }, async () => {
  const lens = 'https://lens.google.com/uploadbyurl?url=https%3A%2F%2Fexample.com%2Fa.png';
  assert.deepEqual(await rightClickThenOpen('#pic', lens, { select: false }), [lens]);
  assert.deepEqual(await rightClickThenOpen('#text', lens, { select: false }), []);
  await closeOtherTabs();
});
