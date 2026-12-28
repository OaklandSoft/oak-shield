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

test('center: status, DNS guide for every browser, copy and open buttons', { timeout: 30000 }, async () => {
  const page = await openCenter();
  assert.match(await page.title(), /Safe browsing center$/);
  assert.equal(await page.locator('#center').isVisible(), true);
  assert.equal(await page.evaluate(() => document.getElementById('center').textContent.includes('__MSG_')), false);
  // Plain Chromium cannot be told apart: the page says so and shows the general steps, not Brave's.
  assert.match(await page.locator('#detected').textContent(), /general steps/);
  assert.equal(await page.locator('#tab-other').getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('#tab-other').textContent(), 'Other Chromium browser');
  assert.match(await page.locator('#dns-steps').textContent(), /Type "DNS" in the search box/);
  assert.equal(await page.locator('#dns-open').textContent(), 'Open the browser settings');
  // Every guide: its own steps and recommendations, no missing text, one tab selected.
  const guides = {
    brave: [/brave:\/\/settings\/security/, /Brave Shields/, 'Open brave://settings/security'],
    edge: [/edge:\/\/settings\/privacy/, /SmartScreen/, 'Open edge://settings/privacy'],
    chrome: [/chrome:\/\/settings\/security/, /Enhanced protection[\s\S]*Always use secure connections/, 'Open chrome://settings/security'],
    other: [/DNS-over-HTTPS/, /Opera and Vivaldi/, 'Open the browser settings'],
  };
  for (const [key, [steps, recs, open]] of Object.entries(guides)) {
    await page.click(`#tab-${key}`);
    const selected = await page.locator('#browser-pick button[aria-selected="true"]').evaluateAll((bs) => bs.map((b) => b.id));
    assert.deepEqual(selected, [`tab-${key}`]);
    const text = await page.locator('#dns-steps').textContent() + await page.locator('#recs').textContent();
    assert.match(await page.locator('#dns-steps').textContent(), steps, key);
    assert.match(await page.locator('#recs').textContent(), recs, key);
    assert.equal(await page.locator('#dns-open').textContent(), open);
    assert.doesNotMatch(text, /\bcenter[A-Z]\w+|\$1/, `${key}: a text is missing`);
  }
  await page.click('#tab-chrome');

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

// The center reads the browser from navigator.brave and navigator.userAgentData: overridden here.
async function openAs(agent) {
  const page = await h.context.newPage();
  await page.addInitScript((a) => {
    if (a.brave) Object.defineProperty(Navigator.prototype, 'brave', { get: () => ({ isBrave: async () => true }) });
    if (a.brands) {
      const data = { brands: a.brands.map((brand) => ({ brand, version: '140' })), mobile: false, platform: 'Windows' };
      Object.defineProperty(Navigator.prototype, 'userAgentData', { get: () => data });
    }
  }, agent);
  await page.goto(url);
  await page.waitForSelector('#dns-steps li');
  return page;
}

test('center: recognizes Chrome, Opera and Brave', { timeout: 30000 }, async () => {
  for (const [agent, tab, detected] of [
    [{ brands: ['Chromium', 'Google Chrome'] }, 'chrome', 'Detected: Google Chrome.'],
    [{ brands: ['Chromium', 'Opera'] }, 'other', 'Detected: Opera.'],
    [{ brave: true, brands: ['Chromium', 'Brave'] }, 'brave', 'Detected: Brave.'],
    [{ brands: ['Chromium', 'Microsoft Edge'] }, 'edge', 'Detected: Microsoft Edge.'],
  ]) {
    const page = await openAs(agent);
    await waitFor(async () => (await page.locator('#detected').textContent()) === detected, 3000);
    assert.equal(await page.locator(`#tab-${tab}`).getAttribute('aria-selected'), 'true', detected);
    await page.close();
  }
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

test('center: "Protect your sessions" shows OakShield\'s part and the five steps with their pages', { timeout: 40000 }, async () => {
  const page = await openAs({ brands: ['Chromium', 'Microsoft Edge'] });
  await page.waitForSelector('#sess-steps li');
  assert.deepEqual(await page.locator('#sess-checks li').evaluateAll((lis) => lis.map((l) => l.className)), ['ok', 'ok', 'ok']);
  assert.equal(await page.locator('#sess-off').isHidden(), true);
  const steps = await page.locator('#sess-steps li').evaluateAll((lis) => lis.map((l) => ({
    title: l.querySelector('.r-title').textContent,
    buttons: [...l.querySelectorAll('button')].map((b) => b.textContent),
  })));
  assert.deepEqual(steps, [
    { title: '1. Use passkeys', buttons: ['Google', 'Microsoft', 'Apple'] },
    { title: '2. Sign out of sessions you do not recognise', buttons: ['Google', 'Microsoft'] },
    { title: '3. Keep your browser up to date', buttons: ['Open edge://settings/help'] },
    { title: '4. Review your extensions', buttons: ['Open edge://extensions'] },
    { title: '5. Never paste commands a website asks for', buttons: [] },
  ]);
  assert.equal(await page.evaluate(() => document.getElementById('sessions').textContent.includes('__MSG_')), false);
  // The buttons open the official pages (nothing is opened before a click).
  const tabUrls = () => h.storage(async () => (await chrome.tabs.query({})).map((t) => t.pendingUrl || t.url));
  for (const [step, n, want] of [[0, 0, 'https://myaccount.google.com/signinoptions/passkeys'], [1, 1, 'https://account.live.com/Activity'],
    [3, 0, 'chrome://extensions/']]) {
    assert.ok(!(await tabUrls()).includes(want), want);
    const opened = h.context.waitForEvent('page');
    await page.locator('#sess-steps li').nth(step).locator('button').nth(n).click();
    const tab = await opened;
    // https pages: the tab's address as the extension sees it; the browser's own pages (chrome://) hide
    // their address from extensions, so the test browser's view of the tab is used for those.
    const same = (u) => u === want || u === want.replace(/\/$/, '');
    await waitFor(async () => same(tab.url()) || (await tabUrls()).some(same), 5000);
    await tab.close();
  }
  // Another Chromium browser: the browser's own pages get a generic label.
  await page.locator('#tab-other').click();
  assert.equal(await page.locator('#sess-steps li').nth(2).locator('button').textContent(), 'Open the browser settings');
  await page.close();
});

test('center: "Protect your sessions" points to Protection when one of its switches is off', { timeout: 30000 }, async () => {
  await h.storage(() => chrome.storage.local.set({ toggles: { phishing: false, clickfix: false }, downloadAsk: 'never' }));
  const page = await openCenter();
  const items = await page.locator('#sess-checks li').evaluateAll((lis) => lis.map((l) => [l.className, l.textContent]));
  assert.deepEqual(items.map((i) => i[0]), ['warn', 'warn', 'warn']);
  assert.match(items[0][1], /fake sign-in warning is off/);
  assert.match(items[1][1], /"Never"/);
  await page.locator('#sess-off a').click();
  await page.locator('#protection').waitFor({ state: 'visible', timeout: 5000 });
  await page.close();
});
