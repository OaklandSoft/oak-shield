// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// Shared e2e harness: Chromium with the unpacked extension (temp profile) + the attack lab.
import { chromium } from 'playwright-core';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startLab } from '../lab/server.mjs';
import { findChromium, containerArgs } from '../../scripts/find-chromium.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const extPath = join(root, 'extension');
// Only the lab is reachable: any other host fails to resolve, so a test can never contact a real
// (possibly malicious) site, e.g. a block-list domain after "Continue".
// A few test domains point at the local machine too: look-alike domains (anti-phishing tests),
// two "public" sites for the HTTPS-upgrade tests and the device sign-in pages.
export const LOOKALIKE_HOSTS = ['paypa1.com', 'paypal.com.secure-login.test', 'xn--pypal-4ve.com'];
export const HTTPS_TEST_HOSTS = ['oak-https-ok.com', 'oak-http-only.com'];
// Official device sign-in pages, served by a local https server (devicecode.test.mjs).
export const DEVICE_CODE_HOSTS = ['login.microsoftonline.com', 'accounts.google.com', 'github.com'];
export const NO_REAL_DNS = '--host-resolver-rules=' + [...LOOKALIKE_HOSTS, ...HTTPS_TEST_HOSTS, ...DEVICE_CODE_HOSTS].map((d) => `MAP ${d} 127.0.0.1`).join(', ') +
  ', MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function waitFor(fn, timeout = 10000) {
  const end = Date.now() + timeout;
  for (;;) {
    if (await fn()) return;
    if (Date.now() > end) throw new Error('waitFor timed out');
    await sleep(100);
  }
}

// `extension`: another copy of the extension to load (see list-update.test.mjs).
export async function launch({ args = [], env = {}, extension = extPath, lang = 'en-US' } = {}) {
  const lab = await startLab();
  const userDir = await mkdtemp(join(tmpdir(), 'oakshield-e2e-'));
  const context = await chromium.launchPersistentContext(userDir, {
    executablePath: findChromium(),
    headless: true,
    locale: lang,
    env: { ...process.env, ...env },
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`, `--lang=${lang}`, NO_REAL_DNS, '--no-proxy-server', ...containerArgs(), ...args],
  });
  const sw = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
  const h = { lab, context, sw, userDir };

  // Popup-guard registrations only (oak-main*); allRegistered() includes the anti-malware guards.
  h.allRegistered = () => h.sw.evaluate(() => chrome.scripting.getRegisteredContentScripts());
  h.registeredIds = async () => (await h.allRegistered()).map((s) => s.id).filter((id) => id.startsWith('oak-main')).sort();

  // Waits for the registrations, not only their ids: switching a site off (or back) only changes
  // the default guard's excludeMatches, which is updated in place under the same id.
  h.setSiteModes = async (siteModes, expectIds) => {
    await h.sw.evaluate((m) => chrome.storage.local.set({ siteModes: m }), siteModes);
    await waitFor(async () => JSON.stringify(await h.registeredIds()) === JSON.stringify(expectIds));
    const def = (await h.sw.evaluate(async () => (await chrome.storage.local.get('defaultMode')).defaultMode)) || 'smart';
    const defId = def === 'smart' ? 'oak-main' : `oak-main-${def}`;
    const want = Object.entries(siteModes).filter(([, m]) => m !== def)
      .flatMap(([k]) => (/^\d{1,3}(\.\d{1,3}){3}$/.test(k) ? [`*://${k}/*`] : [`*://${k}/*`, `*://*.${k}/*`])).sort();
    await waitFor(async () => {
      const cur = (await h.allRegistered()).find((s) => s.id === defId);
      return !!cur && JSON.stringify([...(cur.excludeMatches || [])].sort()) === JSON.stringify(want);
    });
  };

  h.storage = (fn, arg) => h.sw.evaluate(fn, arg);

  // Opens a lab page, performs `action`, and reports which new tabs/windows survived.
  h.run = async (pageName, action, { wait = 1500, keep = false } = {}) => {
    const page = await context.newPage();
    await page.goto(`${lab.same}/${pageName}`);
    await page.waitForLoadState('load');
    const opened = [];
    const onPage = (p) => { if (p !== page) opened.push(p); };
    context.on('page', onPage);
    await action(page);
    await page.waitForTimeout(wait);
    context.off('page', onPage);
    const alive = opened.filter((p) => !p.isClosed());
    const urls = alive.map((p) => p.url());
    if (!keep) for (const p of alive) await p.close().catch(() => {});
    return { page, opened: alive, alive: alive.length, urls, title: await page.title(), url: page.url() };
  };

  h.blockLogFor = async (page) => {
    const url = page.url();
    return h.sw.evaluate(async (u) => {
      const [tab] = await chrome.tabs.query({ url: u.split('#')[0] });
      const all = (await chrome.storage.session.get('oakTabBlocks')).oakTabBlocks || {};
      return tab ? all[tab.id] || null : null;
    }, url);
  };

  h.close = async () => {
    await context.close().catch(() => {});
    lab.server.closeAllConnections();
    lab.server.close();
    await rm(userDir, { recursive: true, force: true }).catch(() => {});
  };

  await waitFor(async () => (await h.registeredIds()).includes('oak-main'));
  return h;
}

export async function clickCenter(page, selector, button = 'left') {
  const box = await page.locator(selector).boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button });
}

// ---- the on-page notice lives in a *closed* shadow root: read it through CDP (pierce) ----------
function walk(node, visit) {
  visit(node);
  for (const c of node.children || []) walk(c, visit);
  for (const s of node.shadowRoots || []) walk(s, visit);
  if (node.contentDocument) walk(node.contentDocument, visit);
}

/** Returns null when no notice is shown, else { hosts, text, buttons: {action: nodeId}, cdp }. */
export async function readNotice(page) {
  const cdp = await page.context().newCDPSession(page);
  const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  const hosts = [];
  walk(root, (n) => { if (n.nodeName === 'OAKSHIELD-NOTICE') hosts.push(n); });
  if (!hosts.length) { await cdp.detach().catch(() => {}); return null; }
  const buttons = {};
  const text = [];
  walk(hosts[0], (n) => {
    if (n.nodeType === 3) text.push(n.nodeValue);
    const a = n.attributes || [];
    const i = a.indexOf('data-action');
    if (i >= 0 && i % 2 === 0) buttons[a[i + 1]] = n.nodeId;
  });
  return { hosts: hosts.length, text: text.join(' '), buttons, cdp };
}

export async function waitNotice(page, timeout = 4000) {
  let n = null;
  await waitFor(async () => {
    if (n) await n.cdp.detach().catch(() => {});
    n = await readNotice(page);
    return n !== null;
  }, timeout);
  return n;
}

/** A real (trusted) mouse click on one of the notice's buttons. */
export async function clickNotice(page, notice, action) {
  const nodeId = notice.buttons[action];
  if (!nodeId) throw new Error(`notice has no "${action}" button`);
  const { model } = await notice.cdp.send('DOM.getBoxModel', { nodeId });
  const q = model.border;
  const x = (q[0] + q[2] + q[4] + q[6]) / 4;
  const y = (q[1] + q[3] + q[5] + q[7]) / 4;
  await notice.cdp.detach().catch(() => {});
  // The notice ignores clicks during its first 500 ms (clickjacking protection), like a person would wait.
  await sleep(600);
  await page.mouse.click(x, y);
}
