// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: copies of a brand's sign-in page (session theft through a man-in-the-middle sign-in
// page). The lab page carries the official form fields; on localhost (not the brand's domain) it must
// warn before anything is typed, and on the brand's own domain (mapped to the lab) it must not.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { launch, waitFor, sleep, readNotice, waitNotice, clickNotice } from './harness.mjs';

let h;
before(async () => { h = await launch(); });
after(async () => { await h?.close(); });
// The official-domain check is served over plain http: keep the HTTPS upgrade off here.
const NO_HTTPS = { httpsUpgrade: false };
beforeEach(async () => {
  await h.storage(() => chrome.storage.local.remove(['phishingTrusted', 'noticeMode']));
  await h.storage((t) => chrome.storage.local.set({ toggles: t }), NO_HTTPS);
  await waitFor(async () => !(await h.sw.evaluate(() => chrome.declarativeNetRequest.getSessionRules())).some((r) => r.action.type === 'upgradeScheme'));
});

const clone = (query, base = h.lab.same) => `${base}/clone-login.html?${query}`;
async function open(url) {
  const page = await h.context.newPage();
  await page.goto(url);
  await page.waitForLoadState('load');
  return page;
}
async function noDialog(page, ms = 1500) {
  await sleep(ms);
  const n = await readNotice(page);
  if (n) await n.cdp.detach().catch(() => {});
  assert.equal(n, null, 'no warning expected');
}

test('cloned sign-in: a copy of Microsoft\'s page warns on load and covers the page', { timeout: 30000 }, async () => {
  const page = await open(clone('brand=microsoft'));
  const n = await waitNotice(page);
  assert.match(n.text, /Fake sign-in page/);
  assert.match(n.text, /Do not type your email or password/);
  assert.match(n.text, /copies the Microsoft sign-in page, but it is on localhost, which does not belong to Microsoft/);
  assert.deepEqual(Object.keys(n.buttons).sort(), ['dismiss', 'leave', 'trust']);
  // It covers the whole page.
  const covers = await page.evaluate(() => {
    const host = document.querySelector('oakshield-notice');
    const r = host.getBoundingClientRect();
    return r.width >= innerWidth - 1 && r.height >= innerHeight - 1;
  });
  assert.ok(covers, 'the warning covers the page');
  // Logged with its own reason (the log is saved a moment after the warning).
  const reasons = async () => ((await h.blockLogFor(page)) || { log: [] }).log.map((e) => e.reason);
  await waitFor(async () => (await reasons()).includes('cloned-login'), 5000);
  await clickNotice(page, n, 'leave');
  await waitFor(() => !page.url().includes('clone-login'), 5000);
  await page.close();
});

test('cloned sign-in: Google, Apple, linked Microsoft images and a form drawn late', { timeout: 60000 }, async () => {
  for (const [query, brand] of [['brand=google', 'Google'], ['brand=apple', 'Apple'], ['brand=cdn', 'Microsoft'], ['brand=microsoft&late=1', 'Microsoft']]) {
    const page = await open(clone(query));
    const n = await waitNotice(page, 6000);
    assert.match(n.text, new RegExp(`copies the ${brand} sign-in page`), query);
    await n.cdp.detach();
    await page.close();
  }
});

test('cloned sign-in: inside a frame from another site, the warning shows on the page', { timeout: 30000 }, async () => {
  const page = await h.context.newPage();
  await page.goto(`${h.lab.same}/login.html`);
  await page.evaluate((src) => {
    const f = document.createElement('iframe');
    f.src = src;
    document.body.append(f);
  }, clone('brand=microsoft', h.lab.cross));
  const n = await waitNotice(page, 6000);
  assert.match(n.text, /but it is on 127\.0\.0\.1/);
  await n.cdp.detach();
  await page.close();
});

test('cloned sign-in: no warning on the brand\'s own domain or on ordinary sign-in pages', { timeout: 30000 }, async () => {
  let page = await open(clone('brand=microsoft', `http://login.microsoftonline.com:${h.lab.port}`));
  await page.click('#i0116');
  await noDialog(page);
  await page.close();
  page = await open(`${h.lab.same}/login.html`);
  await page.click('#email');
  await page.click('#password');
  await noDialog(page);
  await page.close();
});

test('cloned sign-in: "I trust this site" is remembered, and the switch turns it off', { timeout: 30000 }, async () => {
  let page = await open(clone('brand=google'));
  const n = await waitNotice(page);
  await clickNotice(page, n, 'trust');
  await waitFor(async () => (await h.storage(() => chrome.storage.local.get('phishingTrusted'))).phishingTrusted?.localhost === true);
  await page.reload();
  await noDialog(page);
  await page.close();
  await h.storage(() => chrome.storage.local.remove('phishingTrusted'));
  await h.storage((t) => chrome.storage.local.set({ toggles: { ...t, phishing: false } }), NO_HTTPS);
  page = await open(clone('brand=microsoft'));
  await noDialog(page);
  await page.close();
});
