// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: the user's own block list ("Block this site" in the popup, the settings page) and the
// "Report" links. No real site is contacted: hosts that are not mapped to the lab never resolve.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { launch, waitFor } from './harness.mjs';

let h;
let siteUrl; // a lab page served under a real-looking name (mapped to 127.0.0.1 by the harness)
const SITE = 'oak-http-only.com';

before(async () => {
  h = await launch();
  siteUrl = `http://${SITE}:${new URL(h.lab.same).port}/popup-button.html`;
});
after(async () => { await h?.close(); });
beforeEach(async () => {
  // The site is served over http only: no HTTPS upgrade in this file.
  await h.storage(() => chrome.storage.local.set({ toggles: { httpsUpgrade: false } }));
  await h.storage(() => chrome.storage.local.remove('userBlocked'));
  await waitFor(async () => (await userRules()).length === 0);
});

const userRules = () => h.storage(() => chrome.declarativeNetRequest.getDynamicRules());
const userBlocked = () => h.storage(async () => (await chrome.storage.local.get('userBlocked')).userBlocked || {});
const isUserBlockedPage = (u) => /^chrome-extension:\/\/[^/]+\/blocked\/blocked\.html\?list=user$/.test(u);
const tabUrls = () => h.storage(async () => (await chrome.tabs.query({})).map((t) => t.url || t.pendingUrl));

// The popup acts on the active tab: open it, bring the site to the front, reload the popup.
async function openPopupFor(page) {
  const popup = await h.context.newPage();
  await popup.goto(new URL('/popup/popup.html', h.sw.url()).href);
  await page.bringToFront();
  await popup.reload();
  await popup.locator('#site-card').waitFor({ state: 'visible', timeout: 5000 });
  return popup;
}

test('own list: "Block this site" asks first, then the tab shows the warning page; "Unblock" opens it again', { timeout: 40000 }, async () => {
  const page = await h.context.newPage();
  await page.goto(siteUrl);
  const popup = await openPopupFor(page);

  // First click only asks.
  await popup.click('#block-site');
  assert.match(await popup.locator('#block-confirm').innerText(), new RegExp(SITE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.deepEqual(await userBlocked(), {});
  await popup.click('#block-no');
  assert.equal(await popup.locator('#block-confirm').isHidden(), true);

  await popup.click('#block-site');
  await popup.click('#block-yes');
  await waitFor(() => isUserBlockedPage(page.url()));
  assert.deepEqual(await userBlocked(), { [SITE]: true });
  const rules = await userRules();
  assert.equal(rules.length, 1);
  assert.deepEqual(rules[0].condition.requestDomains, [SITE]);

  await page.waitForSelector('#box:not([hidden])');
  const text = await page.locator('#box').innerText();
  assert.match(text, /Blocked by you/);
  assert.match(text, /Unblock and open/);
  assert.doesNotMatch(text, /own risk/, 'no "continue at my own risk" on the own list');

  // "Unblock and open": off the list, rule gone, the page loads again.
  await page.click('#continue');
  await waitFor(() => page.url() === siteUrl);
  assert.deepEqual(await userBlocked(), {});
  await waitFor(async () => (await userRules()).length === 0);
  await page.close();
});

test('own list: sites added in the settings page block their subdomains too, and can be removed', { timeout: 40000 }, async () => {
  const opt = await h.context.newPage();
  await opt.goto(new URL('/options/options.html#protection', h.sw.url()).href);
  await opt.fill('#user-block-input', 'https://www.evil-example.com/some/page');
  await opt.click('#user-block-add button[type=submit]');
  await opt.waitForSelector('#user-blocked-list li:has-text("evil-example.com")');
  await waitFor(async () => (await userRules()).length === 1);

  const page = await h.context.newPage();
  await page.goto('http://cdn.evil-example.com/x').catch(() => {});
  await waitFor(() => isUserBlockedPage(page.url()));

  await opt.bringToFront();
  await opt.locator('#user-blocked-list li button').click();
  await waitFor(async () => (await userRules()).length === 0);
  assert.deepEqual(await userBlocked(), {});
  await opt.waitForSelector('#user-blocked-list', { state: 'detached' });
  await page.close();
  await opt.close();
});

test('own list: invalid entries in a backup are dropped, valid ones are applied', { timeout: 30000 }, async () => {
  const opt = await h.context.newPage();
  await opt.goto(new URL('/options/options.html#protection', h.sw.url()).href);
  const backup = JSON.stringify({ app: 'OakShield', format: 1, settings: { userBlocked: { 'bad-site.com': true, 'NOT VALID': true, 'x.com': 'yes' } } });
  const res = await opt.evaluate((text) => chrome.runtime.sendMessage({ type: 'oak:importSettings', text }), backup);
  assert.equal(res.dropped, 2);
  await waitFor(async () => JSON.stringify((await userRules())[0]?.condition.requestDomains) === '["bad-site.com"]');
  await opt.close();
});

test('report: popup links open the official form in a new tab (nothing is sent by OakShield)', { timeout: 30000 }, async () => {
  const page = await h.context.newPage();
  await page.goto(siteUrl);
  const popup = await openPopupFor(page);
  assert.equal(await popup.locator('#report-box').isHidden(), true);
  await popup.click('#report-site');
  const links = popup.locator('#report-links button');
  assert.equal(await links.count(), 3);
  assert.match(await popup.locator('#report-box').innerText(), /Google/);
  await links.first().click();
  await waitFor(async () => (await tabUrls()).some((u) => u && u.startsWith('https://safebrowsing.google.com/safebrowsing/report_phish/')));
  const formUrls = (await tabUrls()).filter((u) => u && new URL(u).hostname === 'safebrowsing.google.com');
  assert.ok(formUrls.length && formUrls.every((u) => !decodeURIComponent(u).includes(SITE)), 'the address is never put in the form URL');
  await page.close();
});

test('report: "Is this a mistake?" on the ads warning page goes to the list maintainers', { timeout: 30000 }, async () => {
  const rules = JSON.parse(await readFile(new URL('../../extension/rules/ads.json', import.meta.url), 'utf8'));
  const adsDomain = rules[0].condition.requestDomains[0];
  const page = await h.context.newPage();
  await page.goto(`http://${adsDomain}/`).catch(() => {});
  await waitFor(() => /blocked\.html\?list=ads&src=easylist-popup$/.test(page.url()));
  await page.waitForSelector('#report:not([hidden])');
  assert.match(await page.locator('#report').innerText(), /Is this a mistake\?/);
  await page.click('#report-link');
  await waitFor(async () => (await tabUrls()).some((u) => u && u.startsWith('https://github.com/easylist/easylist/issues')));
  await page.waitForSelector('#report-status:not([hidden])');
  await page.close();
});
