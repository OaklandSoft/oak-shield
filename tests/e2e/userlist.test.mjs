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
// The site name as a regular expression (every special character escaped).
const SITE_RE = new RegExp(SITE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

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
// The addresses of the tabs that match, kept as soon as one appears: these tests never reach the
// internet, so a moment later the tab shows the browser's error page and its address is gone.
async function waitForTabs(match) {
  let found = [];
  await waitFor(async () => (found = (await tabUrls()).filter((u) => u && match(u))).length > 0);
  return found;
}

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
  assert.match(await popup.locator('#block-confirm').innerText(), SITE_RE);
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

test('report: "Report…" opens its own screen; Google opens the official form (nothing is sent by OakShield)', { timeout: 30000 }, async () => {
  const page = await h.context.newPage();
  await page.goto(siteUrl);
  const popup = await openPopupFor(page);
  assert.equal(await popup.locator('#report-screen').isHidden(), true);
  await popup.click('#report-site');
  await popup.locator('#report-screen').waitFor({ state: 'visible' });
  // The menu is gone while the report screen is open (no duplicated buttons).
  assert.equal(await popup.locator('#main').isHidden(), true);
  assert.equal(await popup.locator('#tool-card').isHidden(), true);
  assert.match(await popup.locator('#report-title').innerText(), SITE_RE);
  const who = popup.locator('input[name="report-who"]');
  assert.deepEqual(await who.evaluateAll((els) => els.map((e) => e.value)), ['google-phish', 'google-malware', 'microsoft', 'oakshield']);
  assert.equal(await popup.locator('input[name="report-who"]:checked').count(), 0, 'nothing is chosen beforehand');
  assert.equal(await popup.locator('#report-next').isDisabled(), true);

  // "Back" puts the menu back as it was.
  await popup.click('#report-back');
  assert.equal(await popup.locator('#report-screen').isHidden(), true);
  assert.equal(await popup.locator('#main').isVisible(), true);
  assert.equal(await popup.locator('#tool-card').isVisible(), true);

  await popup.click('#report-site');
  await popup.locator('label.choice:has(input[value="google-phish"])').click();
  assert.equal(await popup.locator('#report-next').isEnabled(), true);
  await popup.click('#report-next');
  const formUrls = await waitForTabs((u) => u.startsWith('https://safebrowsing.google.com/safebrowsing/report_phish/'));
  assert.ok(formUrls.every((u) => !SITE_RE.test(decodeURIComponent(u))), 'the address is never put in the form URL');
  await popup.close();
  await page.close();
});

test('report: to OakShield, the GitHub form gets only the site name (with [.]), the choice and the version', { timeout: 30000 }, async () => {
  const page = await h.context.newPage();
  await page.goto(siteUrl + '?private=secret');
  const popup = await openPopupFor(page);
  await popup.click('#report-site');
  await popup.locator('label.choice:has(input[value="oakshield"])').click();
  await popup.click('#report-next');
  await popup.locator('#report-step-oak').waitFor({ state: 'visible' });
  assert.equal(await popup.locator('#report-step-who').isHidden(), true);
  assert.equal(await popup.locator('input[name="report-kind"]:checked').count(), 0, 'nothing is chosen beforehand');
  assert.equal(await popup.locator('#report-open').isDisabled(), true);
  const version = await h.storage(() => chrome.runtime.getManifest().version);
  const sent = await popup.locator('.sent-box').innerText();
  assert.match(sent, SITE_RE);
  assert.ok(sent.includes(version));

  // "Back" from the second step returns to the first one, still on the report screen.
  await popup.click('#report-back');
  assert.equal(await popup.locator('#report-step-who').isVisible(), true);
  await popup.click('#report-next');

  await popup.locator('label.choice:has(input[value="dangerous"])').click();
  await popup.click('#report-open');
  const isForm = (u) => u && u.startsWith('https://github.com/OaklandSoft/oak-shield/issues/new');
  const u = new URL((await waitForTabs(isForm))[0]);
  assert.deepEqual([...u.searchParams.keys()].sort(), ['domain', 'template', 'title', 'version']);
  assert.equal(u.searchParams.get('template'), '5-report-dangerous.yml');
  assert.equal(u.searchParams.get('domain'), SITE.replace(/\./g, '[.]'));
  assert.equal(u.searchParams.get('version'), version);
  assert.ok(!u.href.includes('secret') && !u.href.includes('popup-button'), 'never the exact page');
  await popup.close();
  await page.close();
});

test('report: OakShield is not offered for a local address', { timeout: 30000 }, async () => {
  const page = await h.context.newPage();
  await page.goto(h.lab.same + '/popup-button.html');
  const popup = await openPopupFor(page);
  await popup.click('#report-site');
  assert.deepEqual(await popup.locator('input[name="report-who"]').evaluateAll((els) => els.map((e) => e.value)),
    ['google-phish', 'google-malware', 'microsoft']);
  await popup.close();
  await page.close();
});

test('report: "Is this a mistake?" on a site blocked by OakShield\'s review opens OakShield\'s form', { timeout: 30000 }, async () => {
  const host = 'oak-reviewed-site.com';
  await h.storage((host) => chrome.declarativeNetRequest.updateSessionRules({ addRules: [{
    id: 777777, priority: 3,
    action: { type: 'redirect', redirect: { extensionPath: '/blocked/blocked.html?list=malware&src=oakshield-review' } },
    condition: { requestDomains: [host], resourceTypes: ['main_frame'] },
  }] }), host);
  try {
    const page = await h.context.newPage();
    await page.goto(`http://${host}/login?user=ana`).catch(() => {});
    await waitFor(() => /blocked\.html\?list=malware&src=oakshield-review$/.test(page.url()));
    await page.waitForSelector('#report:not([hidden])');
    assert.match(await page.locator('#report').innerText(), /Is this a mistake\?\s*Tell OakShield/);
    await page.click('#report-link');
    const isForm = (u) => u && u.startsWith('https://github.com/OaklandSoft/oak-shield/issues/new') && u.includes('6-report-safe');
    const u = new URL((await waitForTabs(isForm))[0]);
    assert.equal(u.searchParams.get('domain'), 'oak-reviewed-site[.]com');
    assert.ok(!u.href.includes('ana'), 'never the exact page');
    await page.waitForSelector('#report-status:not([hidden])');
    assert.match(await page.locator('#report-status').innerText(), /Nothing is sent/);
    await page.close();
  } finally {
    await h.storage(() => chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [777777] }));
  }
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
