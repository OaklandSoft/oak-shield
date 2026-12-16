// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: look-alike domains (phase 4). The test domains resolve to the lab (see harness).
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { launch, waitFor, sleep, readNotice, waitNotice, clickNotice } from './harness.mjs';

let h;
before(async () => { h = await launch(); });
after(async () => { await h?.close(); });
// The look-alike test sites are served over plain http: keep the HTTPS upgrade (phase 6) off here.
const NO_HTTPS = { httpsUpgrade: false };
beforeEach(async () => {
  await h.storage(() => chrome.storage.local.remove(['phishingTrusted', 'noticeMode']));
  await h.storage((t) => chrome.storage.local.set({ toggles: t }), NO_HTTPS);
  await waitFor(async () => !(await h.sw.evaluate(() => chrome.declarativeNetRequest.getSessionRules())).some((r) => r.action.type === 'upgradeScheme'));
});

const at = (host) => `http://${host}:${h.lab.port}/login.html`;
async function open(url) {
  const page = await h.context.newPage();
  await page.goto(url);
  await page.waitForLoadState('load');
  return page;
}
async function noDialog(page, ms = 1200) {
  await sleep(ms);
  const n = await readNotice(page);
  if (n) await n.cdp.detach().catch(() => {});
  assert.equal(n, null, 'no warning expected');
}

test('phishing: a clear imitation warns as soon as the page loads', { timeout: 30000 }, async () => {
  const page = await open(at('paypal.com.secure-login.test'));
  const n = await waitNotice(page);
  assert.match(n.text, /may be an imitation/);
  assert.match(n.text, /paypal\.com\.secure-login\.test looks like paypal\.com/);
  assert.deepEqual(Object.keys(n.buttons).sort(), ['dismiss', 'leave', 'trust']);
  await clickNotice(page, n, 'leave');
  await waitFor(() => !page.url().includes('secure-login'), 5000);
  await page.close();
});

test('phishing: look-alike letters (punycode) are shown decoded and encoded', { timeout: 30000 }, async () => {
  const page = await open(at('xn--pypal-4ve.com'));
  const n = await waitNotice(page);
  assert.match(n.text, /pаypal\.com \(xn--pypal-4ve\.com\) looks like paypal\.com/);
  await n.cdp.detach();
  await page.close();
});

test('phishing: a typo domain only warns when a password is about to be typed', { timeout: 30000 }, async () => {
  const page = await open(at('paypa1.com'));
  await noDialog(page);
  await page.click('#email');
  await noDialog(page, 500);
  await page.click('#password');
  const n = await waitNotice(page);
  assert.match(n.text, /Do not type your password here/);
  // "I trust this site" is remembered: no more warnings there.
  await clickNotice(page, n, 'trust');
  await waitFor(async () => (await h.storage(() => chrome.storage.local.get('phishingTrusted'))).phishingTrusted?.['paypa1.com'] === true);
  await page.reload();
  await page.click('#password');
  await noDialog(page);
  // Listed (and removable) in the settings page.
  const opt = await h.context.newPage();
  await opt.goto(new URL('/options/options.html#protection', h.sw.url()).href);
  await opt.locator('#prot-phishing li button').click();
  await waitFor(async () => !(await h.storage(() => chrome.storage.local.get('phishingTrusted'))).phishingTrusted?.['paypa1.com']);
  await opt.close();
  await page.close();
});

test('phishing: ordinary sites never warn, and the switch turns it off', { timeout: 30000 }, async () => {
  let page = await open(`${h.lab.same}/login.html`);
  await page.click('#password');
  await noDialog(page);
  await page.close();
  await h.storage((t) => chrome.storage.local.set({ toggles: { ...t, phishing: false } }), NO_HTTPS);
  page = await open(at('paypal.com.secure-login.test'));
  await noDialog(page);
  await page.close();
});

test('phishing: with notices set to "none" it is only logged', { timeout: 30000 }, async () => {
  await h.storage(() => chrome.storage.local.set({ noticeMode: 'none' }));
  const page = await open(at('paypal.com.secure-login.test'));
  await noDialog(page);
  await page.close();
});
