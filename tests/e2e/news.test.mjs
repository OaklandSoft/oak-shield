// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: Settings → What's new, and the popup line after an update. A real store update
// cannot be simulated here, so the tests store the flag that runtime.onInstalled would write
// (background/news.js; when it is raised is covered by tests/unit/news.test.mjs).
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { launch, waitFor } from './harness.mjs';
import { NEWS, NEWS_SHOWN } from '../../extension/options/news-data.js';

let h;
let version;
const DAY = 24 * 60 * 60 * 1000;

before(async () => {
  h = await launch();
  version = await h.sw.evaluate(() => chrome.runtime.getManifest().version);
});
after(async () => { await h?.close(); });
beforeEach(async () => {
  await h.storage(() => chrome.storage.local.remove('newsUpdate'));
});

const setFlag = (since) => h.storage((f) => chrome.storage.local.set({ newsUpdate: f }), { version, since });
const getFlag = () => h.storage(async () => (await chrome.storage.local.get('newsUpdate')).newsUpdate ?? null);

async function openOptions(hash = '') {
  const page = await h.context.newPage();
  await page.goto(new URL('/options/options.html' + hash, h.sw.url()).href);
  await page.waitForSelector('#version:not(:empty)');
  return page;
}

// The popup acts on the active tab: open it, bring a web page to the front, reload the popup.
async function openPopup() {
  const site = await h.context.newPage();
  await site.goto(`${h.lab.same}/target.html`);
  const popup = await h.context.newPage();
  await popup.goto(new URL('/popup/popup.html', h.sw.url()).href);
  await site.bringToFront();
  await popup.reload();
  await popup.locator('#main').waitFor({ state: 'visible', timeout: 5000 });
  return { site, popup };
}

test("what's new: the section lists the latest versions, the current one first", { timeout: 30000 }, async () => {
  const page = await openOptions('#news');
  assert.equal(await page.locator('#nav a[href="#news"]').count(), 1);
  assert.equal(await page.locator('#news-dot').isVisible(), false, 'no dot without an update');
  assert.match(await page.locator('#news-current').textContent(), new RegExp(version.replace(/\./g, '\\.')));

  const releases = page.locator('#news-list .release');
  assert.equal(await releases.count(), Math.min(NEWS_SHOWN, NEWS.length));
  assert.equal(await releases.first().locator('.release-version').textContent(), version);
  assert.equal(await releases.first().locator('.release-tag').count(), 1, '"New" on the current version');
  assert.equal(await page.locator('#news-list .release-tag').count(), 1);
  const text = await page.locator('#news').innerText();
  assert.equal(/__MSG_|news\d+(Added|Changed|Fixed|Intro)/.test(text), false, 'every text is translated');
  assert.equal(await page.locator('#news-all').getAttribute('href'), 'https://github.com/OaklandSoft/oak-shield/blob/main/CHANGELOG.md');
  await page.close();
});

test("what's new: after an update the menu shows a dot until the section is opened", { timeout: 30000 }, async () => {
  await setFlag(Date.now());
  const page = await openOptions();
  await page.locator('#news-dot').waitFor({ state: 'visible', timeout: 5000 });
  await page.click('#nav a[href="#news"]');
  await waitFor(async () => (await getFlag()) === null);
  assert.equal(await page.locator('#news-dot').isVisible(), false);
  await page.close();
});

test('popup: "Updated to X" after an update, and its button opens What\'s new', { timeout: 30000 }, async () => {
  await setFlag(Date.now());
  const { site, popup } = await openPopup();
  await popup.locator('#update-note').waitFor({ state: 'visible', timeout: 5000 });
  assert.equal(await popup.locator('#update-text').textContent(), `Updated to ${version}`);
  assert.equal(await popup.locator('#update-text b').textContent(), version);

  const opened = h.context.waitForEvent('page');
  await popup.click('#see-news');
  const news = await opened;
  await news.waitForLoadState('load');
  assert.ok(news.url().endsWith('/options/options.html#news'), news.url());
  await waitFor(async () => (await getFlag()) === null);
  await news.close();
  await popup.close().catch(() => {});
  await site.close();
});

test('popup: no line without an update, nor after the notice expires', { timeout: 30000 }, async () => {
  let { site, popup } = await openPopup();
  assert.equal(await popup.locator('#update-note').isVisible(), false);
  await popup.close();
  await site.close();

  await setFlag(Date.now() - 8 * DAY);
  ({ site, popup } = await openPopup());
  assert.equal(await popup.locator('#update-note').isVisible(), false);
  await waitFor(async () => (await getFlag()) === null); // the stale flag is cleaned up
  await popup.close();
  await site.close();
});
