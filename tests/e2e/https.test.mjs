// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: HTTPS upgrade (phase 6). oak-https-ok.com and oak-http-only.com resolve to this
// machine (see harness): the first is served by a local https server with a throw-away
// self-signed certificate, the second only by the plain-http lab.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:https';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, waitFor, sleep } from './harness.mjs';

let h;
let tls;
let tlsDir;
before(async () => {
  tlsDir = await mkdtemp(join(tmpdir(), 'oakshield-tls-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=oak-https-ok.com',
    '-keyout', join(tlsDir, 'key.pem'), '-out', join(tlsDir, 'cert.pem')], { stdio: 'ignore' });
  tls = createServer({ key: await readFile(join(tlsDir, 'key.pem')), cert: await readFile(join(tlsDir, 'cert.pem')) },
    (req, res) => res.writeHead(200, { 'content-type': 'text/html' }).end('<title>secure</title><h1>secure page</h1>'));
  await new Promise((r) => tls.listen(0, '0.0.0.0', r));
  h = await launch({ args: ['--ignore-certificate-errors'] });
});
after(async () => {
  await h?.close();
  tls?.close();
  if (tlsDir) await rm(tlsDir, { recursive: true, force: true });
});
beforeEach(async () => {
  await h.storage(() => chrome.storage.local.remove(['toggles', 'httpsExceptions']));
  await h.storage(() => chrome.storage.session.remove('oakHttpsSession'));
  await waitFor(async () => {
    const rule = (await h.sw.evaluate(() => chrome.declarativeNetRequest.getSessionRules())).find((r) => r.action.type === 'upgradeScheme');
    return rule && !rule.condition.excludedRequestDomains.includes('oak-http-only.com');
  });
});

async function visit(url) {
  const page = await h.context.newPage();
  await page.goto(url).catch(() => {});
  return page;
}
const okUrl = () => `http://oak-https-ok.com:${tls.address().port}/`;
const plainUrl = (path = 'login.html') => `http://oak-http-only.com:${h.lab.port}/${path}`;
const onBlockedPage = (page) => page.url().includes('/blocked/blocked.html?list=https');

test('https: http:// pages load over https:// when the site supports it', { timeout: 30000 }, async () => {
  const page = await visit(okUrl());
  await waitFor(() => { const u = new URL(page.url()); return u.protocol === 'https:' && u.hostname === 'oak-https-ok.com'; }, 5000);
  assert.equal(await page.title(), 'secure');
  await page.close();
});

test('https: local addresses are never upgraded', { timeout: 30000 }, async () => {
  for (const url of [`${h.lab.same}/login.html`, `${h.lab.cross}/login.html`]) {
    const page = await visit(url);
    assert.equal(page.url(), url);
    await page.close();
  }
});

test('https: no secure version → warning page → "Continue over HTTP" for this session', { timeout: 40000 }, async () => {
  const page = await visit(plainUrl());
  await waitFor(() => onBlockedPage(page), 8000);
  await page.locator('#continue').waitFor({ state: 'visible' });
  assert.match(await page.locator('#title').textContent(), /no secure version/);
  assert.match(await page.locator('#lead').textContent(), /oak-http-only\.com/);
  assert.equal(await page.locator('#url').textContent(), plainUrl());
  await page.click('#continue');
  await waitFor(() => page.url() === plainUrl(), 8000);
  assert.equal(await page.title(), 'Sign in');

  // Other pages of that site now load over http directly.
  const again = await visit(plainUrl('cosmetic.html'));
  await sleep(500);
  assert.equal(again.url(), plainUrl('cosmetic.html'));
  await again.close();

  // Listed in the settings page as a session exception; removing it upgrades again.
  const opt = await h.context.newPage();
  await opt.goto(new URL('/options/options.html#protection', h.sw.url()).href);
  const chip = opt.locator('#prot-network li', { hasText: 'oak-http-only.com' });
  assert.match(await chip.textContent(), /until the browser closes/);
  await chip.locator('button').click();
  await waitFor(async () => !((await h.storage(() => chrome.storage.session.get('oakHttpsSession'))).oakHttpsSession || []).length);
  await opt.close();
  const third = await visit(plainUrl());
  await waitFor(() => onBlockedPage(third), 8000);
  await third.close();
  await page.close();
});

test('https: "Go back" on the warning page returns to the previous page, not to the error', { timeout: 30000 }, async () => {
  const page = await visit(`${h.lab.same}/login.html`);
  await page.goto(plainUrl()).catch(() => {});
  await waitFor(() => onBlockedPage(page), 8000);
  await page.locator('#back').waitFor({ state: 'visible' });
  await page.click('#back');
  await waitFor(() => page.url() === `${h.lab.same}/login.html`, 8000);
  await page.close();
});

test('https: permanent exceptions and the switch', { timeout: 40000 }, async () => {
  const opt = await h.context.newPage();
  await opt.goto(new URL('/options/options.html#protection', h.sw.url()).href);
  await opt.fill('#https-add-input', 'https://www.oak-http-only.com/x');
  await opt.click('#https-add button');
  await waitFor(async () => (await h.storage(() => chrome.storage.local.get('httpsExceptions'))).httpsExceptions?.['oak-http-only.com'] === true);
  await waitFor(async () => (await h.sw.evaluate(() => chrome.declarativeNetRequest.getSessionRules()))
    .some((r) => r.action.type === 'upgradeScheme' && r.condition.excludedRequestDomains.includes('oak-http-only.com')));
  let page = await visit(plainUrl());
  await sleep(500);
  assert.equal(page.url(), plainUrl());
  await page.close();

  await h.storage(() => chrome.storage.local.set({ httpsExceptions: {}, toggles: { httpsUpgrade: false } }));
  await waitFor(async () => !(await h.sw.evaluate(() => chrome.declarativeNetRequest.getSessionRules())).some((r) => r.action.type === 'upgradeScheme'));
  page = await visit(plainUrl());
  await sleep(500);
  assert.equal(page.url(), plainUrl());
  await page.close();
  await opt.close();
});
