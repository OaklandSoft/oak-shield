// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: tabs opened from pages that browsers do not let extensions script (Edge's new tab
// page, the extension stores) are not closed as "opened without a click", and a web page cannot
// borrow that exemption. Chromium is told that a local https server is its extension store
// (--apps-gallery-url), which makes it out of reach for extensions exactly like Edge's new tab
// page; chromewebstore.google.com and ntp.msn.com resolve to this machine. The page-level guard is
// removed, as in backstop.test.mjs: the background guard alone decides (raw CDP, see cdp.mjs).
import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:https';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startLab } from '../lab/server.mjs';
import { findChromium } from '../../scripts/find-chromium.mjs';
import { launchRaw, clickCenter } from './cdp.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let lab;
let tls;
let tlsDir;
let browser;
let sw;
let page;

// A page like a store or a new tab page: a tile that opens the ad in a new tab, and a frame.
// (Opened by script, like Edge's tiles: a plain target=_blank link is not reported to extensions
// as a tab opened by the page.)
const storePage = (ad, framed, auto) => `<!DOCTYPE html><title>store</title><style>body{margin:40px}button,iframe{display:block;width:320px;height:90px;font-size:20px}</style>
<button id="go" onclick="window.open('${ad}', '_blank')">Open the tile</button>
${framed ? '<iframe id="frame" src="/inner"></iframe>' : ''}
${auto ? `<script>window.open('${ad}', '_blank')</script>` : ''}`;
const innerPage = (ad) => `<!DOCTYPE html><style>html,body,button{margin:0;width:100%;height:100%}</style>
<button onclick="window.open('${ad}', '_blank')">Open from the frame</button>`;

const port = () => tls.address().port;
const storeUrl = (path = '/detail/some-extension') => `https://chromewebstore.google.com:${port()}${path}`;
const ntpUrl = () => `https://ntp.msn.com:${port()}/edge/ntp?locale=es-ES`;

before(async () => {
  lab = await startLab();
  tlsDir = await mkdtemp(join(tmpdir(), 'oakshield-tls-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=chromewebstore.google.com',
    '-keyout', join(tlsDir, 'key.pem'), '-out', join(tlsDir, 'cert.pem')], { stdio: 'ignore' });
  const ad = `${lab.cross}/ad.html`;
  tls = createServer({ key: await readFile(join(tlsDir, 'key.pem')), cert: await readFile(join(tlsDir, 'cert.pem')) }, (req, res) => {
    const body = req.url.startsWith('/inner') ? innerPage(ad) : storePage(ad, req.url.startsWith('/framed'), /[?&]auto=1/.test(req.url));
    res.writeHead(200, { 'content-type': 'text/html' }).end(body);
  });
  await new Promise((r) => tls.listen(0, '0.0.0.0', r));

  browser = await launchRaw(findChromium(), join(root, 'extension'), [
    '--ignore-certificate-errors',
    // Pages may open tabs without a click: the case the exemption is about (the browser's own
    // popup blocker would otherwise stop them first, which says nothing about OakShield).
    '--disable-popup-blocking',
    `--apps-gallery-url=https://chromewebstore.google.com:${port()}/`,
    '--host-resolver-rules=MAP chromewebstore.google.com 127.0.0.1, MAP ntp.msn.com 127.0.0.1, MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
  ]);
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
  tls?.close();
  if (tlsDir) await rm(tlsDir, { recursive: true, force: true }).catch(() => {});
});

const adTabs = async () => (await browser.list()).filter((t) => t.type === 'page' && t.url.includes('/ad.html'));
afterEach(async () => {
  for (const t of await adTabs()) await browser.closeTarget(t.id);
  await sleep(300);
});

async function go(url) {
  await page.send('Page.navigate', { url });
  await sleep(1500);
}
// The worker may have been stopped: reconnect before talking to it.
async function worker() {
  try { sw.close(); } catch (_) { /* already closed */ }
  sw = await browser.serviceWorker();
  return sw;
}

test('the store page is out of reach for extensions, like Edge\'s new tab page', { timeout: 30000 }, async () => {
  await go(storeUrl());
  const msg = await (await worker()).evaluate(`chrome.tabs.query({}).then(async (tabs) => {
    const t = tabs.find((x) => (x.url || '').startsWith('https://chromewebstore.google.com'));
    try { await chrome.scripting.executeScript({ target: { tabId: t.id }, func: () => 1 }); return 'scripted'; }
    catch (e) { return e.message; }
  })`);
  assert.match(msg, /cannot be scripted/i);
});

test('a tab opened from such a page is left open', { timeout: 30000 }, async () => {
  await go(storeUrl());
  await clickCenter(page, '#go');
  await sleep(2000);
  assert.equal((await adTabs()).length, 1);
});

test('also when the worker was asleep at the click', { timeout: 40000 }, async () => {
  await go(storeUrl('/category/extensions'));
  await browser.stopWorker();
  await clickCenter(page, '#go');
  await sleep(2500);
  assert.equal((await adTabs()).length, 1);
});

test('a listed page that extensions can script is judged as usual', { timeout: 30000 }, async () => {
  // ntp.msn.com is on the list, but plain Chromium lets extensions script it: it opens a tab
  // without a click and that tab is closed, as on any site.
  await go(`${ntpUrl()}&auto=1`);
  await sleep(1500);
  assert.equal((await adTabs()).length, 0);
});

test('a frame inside such a page does not get the exemption', { timeout: 30000 }, async () => {
  await go(storeUrl('/framed'));
  await clickCenter(page, '#frame');
  await sleep(2000);
  assert.equal((await adTabs()).length, 0);
});

// A web page that opens an ad without a click and makes its own tab a protected page in the same
// moment, with the worker awake and asleep (when it wakes, the page may already be the store).
const trickUrl = (how) => `${lab.same}/protected-opener.html?auto=1&how=${how}&to=${encodeURIComponent(storeUrl())}`;
for (const asleep of [false, true]) {
  for (const how of ['navigate', 'replace', 'blank', 'late', 'back']) {
    test(`trick: a page opens an ad and leaves for the store (${how}${asleep ? ', worker asleep' : ''})`, { timeout: 40000 }, async () => {
      if (how === 'back') await go(storeUrl()); // the store is the previous page: the trick goes back to it
      if (asleep) await browser.stopWorker();
      await go(trickUrl(how));
      await sleep(3500);
      assert.deepEqual((await adTabs()).map((t) => t.url), []);
    });
  }
}