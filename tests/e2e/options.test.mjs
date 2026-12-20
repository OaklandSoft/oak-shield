// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: the settings page (options_page) and its background messages.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { launch, waitFor } from './harness.mjs';

let h;
let url;
before(async () => {
  h = await launch();
  url = new URL('/options/options.html', h.sw.url()).href;
});
after(async () => { await h?.close(); });
beforeEach(async () => {
  await h.storage(() => chrome.storage.local.clear());
});

// Opens the settings on one tab (#general when none is given); goTab switches like the menu does.
async function openOptions(hash = '') {
  const page = await h.context.newPage();
  await page.goto(url + hash);
  await page.waitForSelector('#version:not(:empty)');
  return page;
}
async function goTab(page, id) {
  await page.click('#nav a[href="#' + id + '"]');
  await page.locator('#' + id).waitFor({ state: 'visible', timeout: 5000 });
}

test('options: renders every section with translated text', { timeout: 30000 }, async () => {
  const page = await openOptions();
  for (const id of ['general', 'sites', 'destinations', 'protection', 'files', 'backup']) {
    assert.ok(await page.locator(`#${id} h2`).textContent(), id);
  }
  assert.match(await page.locator('#version').textContent(), /^v\d+\.\d+\.\d+$/);
  assert.equal(await page.locator('#default-mode').inputValue(), 'smart');
  // The how-to is shown exactly when file access is off (extensions loaded from the command line get it on).
  const fileAccess = await h.sw.evaluate(() => chrome.extension.isAllowedFileSchemeAccess());
  await goTab(page, 'files');
  assert.equal(await page.locator('#file-howto').isVisible(), !fileAccess);
  assert.match(await page.locator('#file-status').getAttribute('class'), fileAccess ? /\bon\b/ : /\boff\b/);
  assert.equal(await page.evaluate(() => document.body.textContent.includes('__MSG_')), false);
  // Default switches: everything on except WebRTC (needs an optional permission, asked when turned on).
  for (const key of ['listMalware', 'listAds', 'clickfix', 'phishing', 'cosmetic', 'httpsUpgrade']) {
    assert.equal(await page.locator('#tg-' + key).isChecked(), true, key);
  }
  assert.equal(await page.locator('#ch-downloadAsk-programs').isChecked(), true);
  assert.equal(await page.locator('#tg-webrtc').isChecked(), false);
  assert.equal(await h.sw.evaluate(() => chrome.permissions.contains({ permissions: ['privacy'] })), false);
  await page.close();
});

test('options: add a site, change its mode, remove it', { timeout: 30000 }, async () => {
  const page = await openOptions('#sites');
  await page.fill('#add-site-input', 'https://www.Example.co.uk/some/page');
  await page.selectOption('#add-site-mode', 'ask');
  await page.click('#add-site button[type=submit]');
  await page.waitForSelector('#site-rows tr');
  assert.deepEqual((await h.storage(() => chrome.storage.local.get('siteModes'))).siteModes, { 'example.co.uk': 'ask' });
  // The page guard is re-registered for the new mode.
  await waitFor(async () => (await h.registeredIds()).includes('oak-main-ask'));

  await page.locator('#site-rows select').selectOption('off');
  await waitFor(async () => (await h.storage(() => chrome.storage.local.get('siteModes'))).siteModes['example.co.uk'] === 'off');

  await page.locator('#site-rows button').click();
  await waitFor(async () => Object.keys((await h.storage(() => chrome.storage.local.get('siteModes'))).siteModes).length === 0);
  // The page re-renders after the background answers (a moment after storage changes).
  await page.locator('#sites-empty').waitFor({ state: 'visible', timeout: 5000 });

  await page.fill('#add-site-input', 'not a site');
  await page.click('#add-site button[type=submit]');
  await page.waitForSelector('#error:not([hidden])');
  await page.close();
});

test('options: default mode, muted sites and allowed destinations', { timeout: 30000 }, async () => {
  await h.storage(() => chrome.storage.local.set({
    noticeMuted: { 'muted.com': true },
    allowedDestinations: { 'src.com': ['dst.com', 'other.com'] },
  }));
  const page = await openOptions();
  await page.selectOption('#default-mode', 'strict');
  await waitFor(async () => (await h.storage(() => chrome.storage.local.get('defaultMode'))).defaultMode === 'strict');
  await waitFor(async () => (await h.registeredIds()).includes('oak-main-strict'));

  await goTab(page, 'sites');
  await page.locator('#muted-list button').click();
  await waitFor(async () => !(await h.storage(() => chrome.storage.local.get('noticeMuted'))).noticeMuted['muted.com']);

  await goTab(page, 'destinations');
  await page.locator('#dest-groups button[aria-label$="dst.com"]').click();
  await waitFor(async () => {
    const { allowedDestinations } = await h.storage(() => chrome.storage.local.get('allowedDestinations'));
    return JSON.stringify(allowedDestinations) === JSON.stringify({ 'src.com': ['other.com'] });
  });
  await page.close();
});

test('options: export, import (validated) and reset', { timeout: 30000 }, async () => {
  await h.storage(() => chrome.storage.local.set({ siteModes: { 'a.com': 'off' }, noticeMode: 'none' }));
  const page = await openOptions('#backup');
  const send = (msg) => page.evaluate((m) => chrome.runtime.sendMessage(m), msg);

  const { backup } = await send({ type: 'oak:exportSettings' });
  assert.equal(backup.app, 'OakShield');
  assert.deepEqual(backup.settings.siteModes, { 'a.com': 'off' });

  // Through the real file input + confirm dialog.
  const evil = { ...backup, settings: { ...backup.settings, siteModes: { 'b.com': 'ask', 'BAD': 'off' }, extra: 1 } };
  page.once('dialog', (d) => d.accept());
  await page.setInputFiles('#import-file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(evil)) });
  await page.waitForSelector('#status:not([hidden])');
  assert.match(await page.locator('#status').textContent(), /2/); // two invalid entries skipped
  assert.deepEqual((await h.storage(() => chrome.storage.local.get('siteModes'))).siteModes, { 'b.com': 'ask' });

  assert.match((await send({ type: 'oak:importSettings', text: '{nope' })).error, /JSON/);
  assert.match((await send({ type: 'oak:importSettings', text: '{"app":"Other"}' })).error, /backup/);
  assert.match((await send({ type: 'oak:importSettings', text: 'x'.repeat(6 * 1024 * 1024) })).error, /large/);

  page.once('dialog', (d) => d.accept());
  await page.click('#reset');
  // Everything goes except the downloaded lists' state (not a setting: reset keeps the lists).
  await waitFor(async () => Object.keys(await h.storage(() => chrome.storage.local.get(null)))
    .filter((k) => k !== 'listUpdate' && k !== 'listRules').length === 0);
  await page.close();
});

test('options: web pages cannot use the settings messages', { timeout: 30000 }, async () => {
  const page = await h.context.newPage();
  await page.goto(`${h.lab.same}/target.html`);
  // Page scripts have no chrome.runtime for this extension (no externally_connectable).
  assert.equal(await page.evaluate(() => typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage), true);
  await page.close();
});

test('options: About shows the version, the legal notices and working links', { timeout: 30000 }, async () => {
  const page = await openOptions();
  const version = await h.sw.evaluate(() => chrome.runtime.getManifest().version);
  // Reachable from the menu and from the version in the header.
  assert.equal(await page.locator('#nav a[href="#about"]').count(), 1);
  assert.equal(await page.locator('#version').getAttribute('href'), '#about');
  await page.click('#version');
  await waitFor(() => page.evaluate(() => location.hash === '#about'));
  await page.locator('#about').waitFor({ state: 'visible' });

  const text = await page.locator('#about').innerText();
  assert.ok(text.includes(version), 'version');
  assert.ok(text.includes('Copyright © 2026 OaklandSoft'));
  assert.ok(text.includes('OakShield by OaklandSoft'));
  // What a modified version must keep (NOTICE.md, additional term 3), in plain sight.
  const fork = await page.locator('#about-fork').innerText();
  assert.ok(fork.includes('Based on OakShield by OaklandSoft · github.com/OaklandSoft/oak-shield'), fork);
  assert.equal(await page.locator('#about-fork .phrase').isVisible(), true);
  for (const src of ['Phishing.Database', 'PhishDestroy', 'ShadowWhisperer', 'EasyList', 'CC BY-SA 3.0']) {
    assert.ok(text.includes(src), src);
  }
  assert.equal(await page.evaluate(() => document.querySelector('#about').innerText.includes('__MSG_')), false);
  for (const el of await page.locator('#about [data-i18n]').all()) {
    assert.ok((await el.textContent()).trim(), await el.getAttribute('data-i18n'));
  }

  // Links: web ones open in a new tab without access back to this page; the license is bundled.
  const links = await page.locator('#about a[href^="http"]').evaluateAll((as) => as.map((a) => ({
    href: a.href, target: a.target, rel: a.rel,
  })));
  assert.ok(links.length >= 8);
  for (const l of links) {
    assert.match(l.href, /^https:\/\//);
    assert.equal(l.target, '_blank', l.href);
    assert.match(l.rel, /noopener/, l.href);
  }
  assert.equal(await page.locator('#about a[href="mailto:info@oaklandsoft.com"]').count(), 1);
  const [license] = await Promise.all([
    h.context.waitForEvent('page'),
    page.click('#about-license'),
  ]);
  await license.waitForLoadState();
  assert.match(license.url(), /\/legal\/LICENSE\.txt$/);
  assert.match(await license.evaluate(() => document.body.innerText), /GNU GENERAL PUBLIC LICENSE\s+Version 3/);
  await license.close();
  await page.close();
});

test('options: the toolbar popup has a settings button', { timeout: 30000 }, async () => {
  const page = await h.context.newPage();
  await page.goto(new URL('/popup/popup.html', h.sw.url()).href);
  assert.equal(await page.locator('#open-options').isVisible(), true);
  await page.close();
});

test('options: one tab at a time, marked in the menu and the title; back and forward work', { timeout: 30000 }, async () => {
  const shown = (page) => page.evaluate(() => [...document.querySelectorAll('main > section')]
    .filter((s) => getComputedStyle(s).display !== 'none').map((s) => s.id));
  const current = (page) => page.evaluate(() => [...document.querySelectorAll('#nav a[aria-current="page"]')].map((a) => a.hash));
  const page = await openOptions();
  // No address: General.
  assert.deepEqual(await shown(page), ['general']);
  assert.deepEqual(await current(page), ['#general']);
  assert.match(await page.title(), /Settings – General$/);
  assert.equal(await page.locator('#nav a.active').count(), 1);

  // Every menu entry is a tab of this page (the safe browsing center too).
  const tabs = await page.locator('#nav a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  assert.ok(tabs.every((href) => href.startsWith('#')), tabs.join(' '));
  for (const href of tabs) {
    await page.click(`#nav a[href="${href}"]`);
    await waitFor(async () => JSON.stringify(await shown(page)) === JSON.stringify([href.slice(1)]));
    assert.deepEqual(await current(page), [href]);
  }

  await page.click('#nav a[href="#pin"]');
  await waitFor(async () => (await shown(page))[0] === 'pin');
  assert.match(await page.title(), /Settings – PIN$/);
  await page.goBack();
  await waitFor(async () => (await shown(page))[0] === 'about');
  await page.goForward();
  await waitFor(async () => (await shown(page))[0] === 'pin');

  // An unknown address falls back to General.
  await page.goto(url + '#nope');
  await waitFor(async () => (await shown(page))[0] === 'general');
  await page.close();
});
