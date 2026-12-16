// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: cleanup (phase 5) — hiding ad-network boxes and removing overlays automatically.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { launch, clickCenter, waitFor, sleep, readNotice, waitNotice, clickNotice } from './harness.mjs';

let h;
before(async () => { h = await launch(); });
after(async () => { await h?.close(); });
beforeEach(async () => {
  await h.storage(() => chrome.storage.local.remove(['toggles', 'autoOverlay', 'siteModes', 'defaultMode', 'noticeMuted']));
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
  await opt.goto(new URL('/options/options.html#protection', h.sw.url()).href);
  await opt.locator('#prot-cleanup li button').click();
  await waitFor(async () => !(await h.allRegistered()).some((s) => s.id === 'oak-auto-overlay'));
  await opt.close();
});

// ---- automatic removal: notice with "Show it" / "Allow on this site" (1.1.0) ------------------------
async function autoOn() {
  await h.storage(() => chrome.storage.local.set({ autoOverlay: { localhost: true } }));
  await waitFor(async () => (await h.allRegistered()).some((s) => s.id === 'oak-auto-overlay'));
}
async function openWall(query = '') {
  const page = await open('adblock-wall.html?delay=60000' + query);
  await page.waitForLoadState('load');
  await sleep(400); // the automatic script runs at document_idle
  return page;
}
const shown = (page, id) => page.evaluate((i) => {
  const el = document.getElementById(i);
  return !!el && getComputedStyle(el).display !== 'none';
}, id);
const reasonsOf = async (page) => ((await h.blockLogFor(page)) || { log: [] }).log.map((e) => e.reason);

test('auto overlays: a layer the page shows by itself with the hidden attribute is removed, with a notice', { timeout: 30000 }, async () => {
  await autoOn();
  const page = await openWall('&float=800');
  await waitFor(async () => (await page.evaluate(() => !document.getElementById('float').hidden)), 5000);
  await waitFor(async () => !(await shown(page, 'float')), 3000);
  const n = await waitNotice(page);
  assert.match(n.text, /Floating layer removed/);
  assert.match(n.text, /Overlays are removed automatically on this site/);
  assert.deepEqual(Object.keys(n.buttons).sort(), ['always', 'dismiss', 'once']);
  await n.cdp.detach();
  await waitFor(async () => JSON.stringify(await reasonsOf(page)) === '["overlay-hidden"]', 3000);
  await page.close();
});

test('auto overlays: a layer the user opens is removed too; "Show it" brings it back for this page', { timeout: 40000 }, async () => {
  await autoOn();
  const page = await openWall();
  await clickCenter(page, '#open-float');
  await waitFor(async () => !(await shown(page, 'float')), 3000);
  const n = await waitNotice(page);
  await clickNotice(page, n, 'once');
  await waitFor(async () => shown(page, 'float'), 3000);
  // It stays: the page changes it again, the automatic watch leaves it alone.
  await page.evaluate(() => { const f = document.getElementById('float'); f.hidden = true; f.hidden = false; f.style.opacity = '1'; });
  await sleep(1200);
  assert.equal(await shown(page, 'float'), true);
  // Other layers are still removed, and a layer that is not a popup of the page keeps its place.
  await page.evaluate(() => { document.getElementById('float').hidden = true; });
  await clickCenter(page, '#open-lightbox');
  await waitFor(async () => !(await shown(page, 'lightbox')), 3000);
  await waitFor(async () => (await reasonsOf(page)).length === 2, 3000);
  assert.deepEqual(await reasonsOf(page), ['overlay-hidden', 'overlay-hidden']);
  await page.close();
});

test('auto overlays: closing the notice keeps the layer away and does not mute anything', { timeout: 30000 }, async () => {
  await autoOn();
  const page = await openWall();
  await clickCenter(page, '#open-float');
  const n = await waitNotice(page);
  await clickNotice(page, n, 'dismiss');
  await waitFor(async () => (await readNotice(page)) === null, 3000);
  await sleep(600);
  assert.equal(await shown(page, 'float'), false);
  const muted = await h.storage(() => chrome.storage.local.get('noticeMuted'));
  assert.deepEqual(muted.noticeMuted || {}, {});
  await page.close();
});

test('auto overlays: "Allow on this site" turns the option off and brings back every removed layer', { timeout: 40000 }, async () => {
  await autoOn();
  const page = await openWall();
  await clickCenter(page, '#open-lightbox');
  await waitFor(async () => !(await shown(page, 'lightbox')), 3000);
  await clickCenter(page, '#open-float');
  await waitFor(async () => !(await shown(page, 'float')), 3000);
  const n = await waitNotice(page);
  await clickNotice(page, n, 'always');
  await waitFor(async () => (await shown(page, 'float')) && (await shown(page, 'lightbox')), 3000);
  await waitFor(async () => !(await h.allRegistered()).some((s) => s.id === 'oak-auto-overlay'));
  const { autoOverlay } = await h.storage(() => chrome.storage.local.get('autoOverlay'));
  assert.deepEqual(autoOverlay || {}, {});
  // This page stopped watching as well.
  await page.evaluate(() => { const f = document.getElementById('float'); f.hidden = true; f.hidden = false; });
  await sleep(800);
  assert.equal(await shown(page, 'float'), true);
  await page.close();
});

test('auto overlays: with notices off the layer is removed and logged, with no notice', { timeout: 30000 }, async () => {
  await autoOn();
  await h.storage(() => chrome.storage.local.set({ noticeMode: 'none' }));
  try {
    const page = await openWall();
    await clickCenter(page, '#open-float');
    await waitFor(async () => !(await shown(page, 'float')), 3000);
    await sleep(800);
    assert.equal(await readNotice(page), null);
    await waitFor(async () => JSON.stringify(await reasonsOf(page)) === '["overlay-hidden"]', 3000);
    await page.close();
  } finally {
    await h.storage(() => chrome.storage.local.remove('noticeMode'));
  }
});

test('auto overlays: with a PIN the notice has no "Allow on this site" (a permanent change)', { timeout: 30000 }, async () => {
  await autoOn();
  // Any stored record counts as "PIN set" (pin.js); the real hashing is tested in pin.test.mjs.
  await h.storage(() => chrome.storage.local.set({ pin: { pin: { salt: 'AA==', hash: 'AA==', iterations: 1 } } }));
  try {
    const page = await openWall();
    await clickCenter(page, '#open-float');
    const n = await waitNotice(page);
    assert.deepEqual(Object.keys(n.buttons).sort(), ['dismiss', 'once']);
    await clickNotice(page, n, 'once'); // "Show it" changes nothing permanent: still offered
    await waitFor(async () => shown(page, 'float'), 3000);
    await page.close();
  } finally {
    await h.storage(() => chrome.storage.local.remove(['pin', 'pinLock']));
  }
});

test('auto overlays: the popup button on such a site does not end the automatic watch', { timeout: 40000 }, async () => {
  await autoOn();
  const page = await open('adblock-wall.html?delay=300');
  await waitFor(async () => (await wallState(page)).wall === 'none', 5000);
  const popup = await openPopupFor(page);
  await popup.click('#unblock');
  await popup.locator('#unblock-status').waitFor({ state: 'visible', timeout: 5000 });
  await popup.close();
  await page.bringToFront();
  await clickCenter(page, '#open-float');
  await waitFor(async () => !(await shown(page, 'float')), 3000);
  await waitFor(async () => (await reasonsOf(page)).includes('overlay-hidden'), 3000);
  await page.close();
});

test('popup button: on a site without the automatic option it removes the layer and shows no notice', { timeout: 30000 }, async () => {
  const page = await openWall();
  // The user's own press is the decision: nothing to report, nothing to undo from a notice.
  await clickCenter(page, '#open-float');
  assert.equal(await shown(page, 'float'), true, 'without the option the layer stays');
  const popup = await openPopupFor(page);
  await popup.click('#unblock');
  await popup.locator('#unblock-status').waitFor({ state: 'visible', timeout: 5000 });
  await popup.close();
  await page.bringToFront();
  assert.equal(await shown(page, 'float'), false);
  await sleep(600);
  assert.equal(await readNotice(page), null);
  assert.deepEqual(await reasonsOf(page), []);
  await page.close();
});

// ---- registration (1.1.0): guards are updated in place, never taken away first --------------------
test('registration: changing modes never leaves pages without their guards', { timeout: 60000 }, async () => {
  const snaps = await h.storage(async () => {
    const out = [];
    let run = true;
    const poll = (async () => {
      while (run) out.push((await chrome.scripting.getRegisteredContentScripts()).map((s) => s.id));
    })();
    for (const m of ['strict', 'ask', 'smart', 'strict', 'smart']) {
      await chrome.storage.local.set({ defaultMode: m });
      await new Promise((r) => setTimeout(r, 300));
    }
    for (const toggles of [{ clickfix: false }, {}, { cosmetic: false }, {}]) {
      await chrome.storage.local.set({ toggles });
      await new Promise((r) => setTimeout(r, 300));
    }
    run = false;
    await poll;
    return out;
  });
  assert.ok(snaps.length > 20, 'enough snapshots: ' + snaps.length);
  for (const ids of snaps) {
    assert.ok(ids.some((id) => id.startsWith('oak-main')), 'a popup guard is always registered: ' + ids);
    assert.ok(ids.includes('oak-safety'), 'the anti-malware guard is always registered: ' + ids);
  }
  await h.storage(() => chrome.storage.local.remove(['defaultMode', 'toggles']));
  await waitFor(async () => JSON.stringify(await h.registeredIds()) === '["oak-main"]');
});

test('registration: an exclusion that is no longer needed is really cleared', { timeout: 40000 }, async () => {
  await h.storage(() => chrome.storage.local.set({ siteModes: { localhost: 'off' } }));
  await waitFor(async () => ((await h.allRegistered()).find((s) => s.id === 'oak-cosmetic')?.excludeMatches || []).includes('*://localhost/*'));
  await h.storage(() => chrome.storage.local.set({ siteModes: {} }));
  await waitFor(async () => ((await h.allRegistered()).find((s) => s.id === 'oak-cosmetic')?.excludeMatches || []).length === 0);
  const main = (await h.allRegistered()).find((s) => s.id === 'oak-main');
  assert.deepEqual(main.excludeMatches || [], []);
  const page = await open('cosmetic.html');
  assert.equal((await displays(page, ['exo']))['exo'], 'none', 'the site gets the cleanup again');
  await page.close();
});
