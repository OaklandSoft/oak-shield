// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: network block lists (declarativeNetRequest) and the warning page.
// No real site is ever contacted: the harness makes every non-lab host unresolvable.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { launch, waitFor, sleep } from './harness.mjs';

let h;
let adsDomain;
let malwareDomain;
const readRules = async (file) => JSON.parse(await readFile(new URL(`../../extension/rules/${file}`, import.meta.url), 'utf8'));
const firstDomain = async (file) => (await readRules(file))[0].condition.requestDomains[0];
// First domain of the first rule that names this source (&src=<id>).
const sourceDomain = async (file, src) => (await readRules(file)).find((r) => r.action.redirect.extensionPath.endsWith(`&src=${src}`)).condition.requestDomains[0];

before(async () => {
  h = await launch();
  adsDomain = await firstDomain('ads.json');
  malwareDomain = await firstDomain('malware.json');
});
after(async () => { await h?.close(); });
beforeEach(async () => {
  await h.storage(async () => {
    await chrome.storage.local.remove('toggles');
    const ids = (await chrome.declarativeNetRequest.getSessionRules()).map((r) => r.id);
    await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: ids });
  });
  await waitFor(async () => (await h.storage(() => chrome.declarativeNetRequest.getEnabledRulesets())).length === 2);
});

const isBlockedPage = (u) => /^chrome-extension:\/\/[^/]+\/blocked\/blocked\.html\?list=(ads|malware)&src=[a-z0-9-]+$/.test(u);

async function boxText(page) {
  await page.waitForSelector('#box:not([hidden])');
  return page.locator('#box').innerText();
}

test('lists: a page on the ads list is replaced by the warning page', { timeout: 30000 }, async () => {
  const page = await h.context.newPage();
  const target = `http://${adsDomain}/watch?id=1`;
  await page.goto(target).catch(() => {});
  await waitFor(() => isBlockedPage(page.url()));
  assert.match(page.url(), /list=ads&src=easylist-popup$/);
  const text = await boxText(page);
  assert.match(text, /Ad site blocked/);
  assert.ok(text.includes(target), 'shows the blocked address');
  assert.ok(text.includes(adsDomain), 'names the host');
  await page.close();
});

test('lists: an automatic redirect (no click) to a malware domain is stopped', { timeout: 30000 }, async () => {
  const page = await h.context.newPage();
  await page.goto(`${h.lab.same}/auto-redirect.html#http://login.${malwareDomain}/verify`);
  await waitFor(() => isBlockedPage(page.url()));
  assert.match(page.url(), /list=malware&src=phishing-database$/);
  assert.match(await boxText(page), /Dangerous site blocked/);

  // "Go back" returns to the page before.
  await page.click('#back');
  await waitFor(() => page.url().startsWith(h.lab.same));
  await page.close();
});

test('lists: "Continue at my own risk" allows the host for this session only', { timeout: 30000 }, async () => {
  const page = await h.context.newPage();
  const target = `http://${malwareDomain}/page`;
  await page.goto(target).catch(() => {});
  await waitFor(() => isBlockedPage(page.url()));
  await boxText(page);
  page.once('dialog', (d) => d.accept());
  await page.click('#continue');
  // The tab goes to the real address (it cannot resolve here: Chrome's error page for that URL).
  await waitFor(async () => (await h.storage(async () => (await chrome.tabs.query({})).map((t) => t.url))).includes(target));
  const rules = await h.storage(() => chrome.declarativeNetRequest.getSessionRules());
  assert.equal(rules.length, 1);
  assert.deepEqual(rules[0].condition.requestDomains, [malwareDomain]);
  assert.equal(rules[0].action.type, 'allow');

  // Visible (and removable) in the settings page.
  const opt = await h.context.newPage();
  await opt.goto(new URL('/options/options.html#protection', h.sw.url()).href);
  await opt.waitForSelector(`#prot-lists li:has-text("${malwareDomain}")`);
  await opt.locator('#prot-lists li button').click();
  await waitFor(async () => (await h.storage(() => chrome.declarativeNetRequest.getSessionRules())).length === 0);
  await opt.close();
  await page.close();
});

test('lists: cancelling the confirmation keeps the site blocked', { timeout: 30000 }, async () => {
  const page = await h.context.newPage();
  await page.goto(`http://${malwareDomain}/`).catch(() => {});
  await waitFor(() => isBlockedPage(page.url()));
  await boxText(page);
  page.once('dialog', (d) => d.dismiss());
  await page.click('#continue');
  await sleep(500);
  assert.ok(isBlockedPage(page.url()));
  assert.equal((await h.storage(() => chrome.declarativeNetRequest.getSessionRules())).length, 0);
  await page.close();
});

test('lists: in a frame the warning page shows nothing and cannot continue', { timeout: 30000 }, async () => {
  const page = await h.context.newPage();
  await page.goto(`${h.lab.same}/frame-listed.html#http://${adsDomain}/ad`);
  let frame;
  await waitFor(() => (frame = page.frames().find((f) => isBlockedPage(f.url()))));
  await sleep(300);
  assert.equal(await frame.locator('#box').isHidden(), true);
  const res = await frame.evaluate(() => chrome.runtime.sendMessage({ type: 'oak:blockedContinue' }));
  assert.match(res.error, /not allowed/);
  // And it is no way into the settings messages either.
  const res2 = await frame.evaluate(() => chrome.runtime.sendMessage({ type: 'oak:resetSettings' }));
  assert.match(res2.error, /not allowed/);
  await page.close();
});

test('lists: turning a list off in the settings disables its ruleset', { timeout: 30000 }, async () => {
  const opt = await h.context.newPage();
  await opt.goto(new URL('/options/options.html#protection', h.sw.url()).href);
  await opt.waitForSelector('#tg-listAds');
  assert.match(await opt.locator('#prot-lists').innerText(), /domains · Sources: Phishing\.Database, PhishDestroy, ShadowWhisperer, CERT Polska · Updated on \w+ \d{1,2}, \d{4}/);
  await opt.uncheck('#tg-listAds');
  await waitFor(async () => JSON.stringify(await h.storage(() => chrome.declarativeNetRequest.getEnabledRulesets())) === '["malware"]');
  const page = await h.context.newPage();
  await page.goto(`http://${adsDomain}/`).catch(() => {});
  await sleep(500);
  assert.ok(!isBlockedPage(page.url()), 'ads list off: not redirected');
  await page.close();
  await opt.check('#tg-listAds');
  await waitFor(async () => (await h.storage(() => chrome.declarativeNetRequest.getEnabledRulesets())).length === 2);
  await opt.close();
});

// "Is this a mistake?" goes to the maintainers of the list that blocked the site.
for (const [src, label, form] of [
  ['phishing-database', /Phishing\.Database/, 'https://github.com/Phishing-Database/Phishing.Database/issues/new/choose'],
  ['phishdestroy', /PhishDestroy appeal form/, 'https://phishdestroy.io/appeals/'],
  ['shadowwhisperer-malware', /ShadowWhisperer/, 'https://github.com/ShadowWhisperer/BlockLists/issues/new'],
]) {
  test(`lists: a site blocked by ${src} is reported to its maintainers`, { timeout: 30000 }, async () => {
    const domain = await sourceDomain('malware.json', src);
    const page = await h.context.newPage();
    await page.goto(`http://${domain}/x`).catch(() => {});
    await waitFor(() => isBlockedPage(page.url()));
    assert.ok(page.url().endsWith(`&src=${src}`));
    await boxText(page);
    assert.match(await page.locator('#report-link').innerText(), label);
    await page.click('#report-link');
    await waitFor(async () => (await h.storage(async () => (await chrome.tabs.query({})).map((t) => t.pendingUrl || t.url))).includes(form));
    await h.storage(async (u) => { for (const t of await chrome.tabs.query({})) if ((t.pendingUrl || t.url) === u) await chrome.tabs.remove(t.id); }, form);
    await page.close();
  });
}

// CERT Polska has no public form for wrongly listed sites: OakShield's own form, with the site's name.
test('lists: a site blocked by certpl is reported to OakShield', { timeout: 30000 }, async () => {
  const domain = await sourceDomain('malware.json', 'certpl');
  const page = await h.context.newPage();
  await page.goto(`http://${domain}/x`).catch(() => {});
  await waitFor(() => isBlockedPage(page.url()));
  assert.ok(page.url().endsWith('&src=certpl'));
  await boxText(page);
  assert.match(await page.locator('#report-link').innerText(), /Tell OakShield/);
  await page.click('#report-link');
  const isForm = (u) => u && u.startsWith('https://github.com/OaklandSoft/oak-shield/issues/new') && u.includes('6-report-safe');
  await waitFor(async () => (await h.storage(async () => (await chrome.tabs.query({})).map((t) => t.pendingUrl || t.url))).some(isForm));
  await h.storage(async () => { for (const t of await chrome.tabs.query({})) if ((t.pendingUrl || t.url || '').startsWith('https://github.com/OaklandSoft/')) await chrome.tabs.remove(t.id); });
  await page.close();
});
