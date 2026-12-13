// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: cleanup (phase 5) — hiding ad-network boxes and removing overlays automatically.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { launch, clickCenter, waitFor, sleep } from './harness.mjs';

let h;
before(async () => { h = await launch(); });
after(async () => { await h?.close(); });
beforeEach(async () => {
  await h.storage(() => chrome.storage.local.remove(['toggles', 'autoOverlay', 'siteModes']));
  await waitFor(async () => {
    const ids = (await h.allRegistered()).map((s) => s.id);
    return ids.includes('oak-cosmetic') && !ids.includes('oak-auto-overlay');
  });
});

async function open(path) {
  const page = await h.context.newPage();
  await page.goto(`${h.lab.same}/${path}`);
  await page.waitForLoadState('domcontentloaded');
  return page;
}
// The popup acts on the active tab: open it, bring the site to the front, reload the popup.
async function openPopupFor(site) {
  const popup = await h.context.newPage();
  await popup.goto(new URL('/popup/popup.html', h.sw.url()).href);
  await site.bringToFront();
  await popup.reload();
  await popup.locator('#auto-row').waitFor({ state: 'visible', timeout: 5000 });
  return popup;
}
const displays = (page, ids) => page.evaluate((ids) => Object.fromEntries(ids.map((id) => [id, getComputedStyle(document.getElementById(id)).display])), ids);
const HIDDEN = ['exo', 'aads', 'exo-ins', 'M123456ScriptRootC789012'];
const VISIBLE = ['bait', 'generic', 'content'];

test('cosmetic: ad-network boxes are hidden, bait and ordinary content are not', { timeout: 30000 }, async () => {
  const page = await open('cosmetic.html');
  const d = await displays(page, [...HIDDEN, ...VISIBLE]);
  for (const id of HIDDEN) assert.equal(d[id], 'none', id);
  for (const id of VISIBLE) assert.notEqual(d[id], 'none', id);
  await page.close();
});

test('cosmetic: not applied on sites switched Off, nor with the switch off', { timeout: 30000 }, async () => {
  await h.storage(() => chrome.storage.local.set({ siteModes: { localhost: 'off' } }));
  await waitFor(async () => ((await h.allRegistered()).find((s) => s.id === 'oak-cosmetic')?.excludeMatches || []).includes('*://localhost/*'));
  let page = await open('cosmetic.html');
  assert.notEqual((await displays(page, ['exo']))['exo'], 'none');
  await page.close();

  await h.storage(() => chrome.storage.local.set({ siteModes: {}, toggles: { cosmetic: false } }));
  await waitFor(async () => !(await h.allRegistered()).some((s) => s.id === 'oak-cosmetic'));
  page = await open('cosmetic.html');
  assert.notEqual((await displays(page, ['exo']))['exo'], 'none');
  await page.close();
});

const wallState = (page) => page.evaluate(() => {
  const w = document.getElementById('wall');
  return {
    wall: w ? getComputedStyle(w).display : 'absent',
    overflow: getComputedStyle(document.documentElement).overflowY + '/' + getComputedStyle(document.body).overflowY,
  };
});

test('auto overlays: without the option the wall stays', { timeout: 30000 }, async () => {
  const page = await open('adblock-wall.html?delay=200');
  await sleep(1500);
  const s = await wallState(page);
  assert.equal(s.wall, 'flex');
  assert.match(s.overflow, /hidden/);
  await page.close();
});

test('auto overlays: the popup option removes late walls (and their comebacks) on that site', { timeout: 40000 }, async () => {
  // Turn it on from the toolbar popup, as the user would.
  const site = await open('adblock-wall.html?delay=60000');
  const popup = await openPopupFor(site);
  await popup.locator('#auto-overlay').check();
  await waitFor(async () => (await h.allRegistered()).some((s) => s.id === 'oak-auto-overlay'));
  assert.equal(await popup.locator('#reload-row').isVisible(), true);
  await popup.close();
  await site.close();

  const page = await open('adblock-wall.html?delay=1000');
  await waitFor(async () => (await wallState(page)).wall === 'flex' || (await wallState(page)).wall === 'none', 5000);
  await waitFor(async () => {
    const s = await wallState(page);
    return s.wall === 'none' && !/hidden/.test(s.overflow);
  }, 5000);
  await sleep(2000); // the page shows the wall again once
  assert.equal((await wallState(page)).wall, 'none');
  await page.close();

  // Listed in the settings page, removable there.
  const opt = await h.context.newPage();
  await opt.goto(new URL('/options/options.html', h.sw.url()).href);
  await opt.locator('#prot-cleanup li button').click();
  await waitFor(async () => !(await h.allRegistered()).some((s) => s.id === 'oak-auto-overlay'));
  await opt.close();
});

test('auto overlays: a layer the user opens on purpose stays', { timeout: 30000 }, async () => {
  await h.storage(() => chrome.storage.local.set({ autoOverlay: { localhost: true } }));
  await waitFor(async () => (await h.allRegistered()).some((s) => s.id === 'oak-auto-overlay'));
  const page = await open('adblock-wall.html?delay=60000');
  await page.waitForLoadState('load');
  await sleep(300);
  await clickCenter(page, '#open-lightbox');
  await sleep(1000);
  const d = await page.evaluate(() => getComputedStyle(document.getElementById('lightbox')).display);
  assert.equal(d, 'flex');
  await page.close();
});
