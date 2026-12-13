// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: dangerous downloads (phase 3). Raw CDP instead of Playwright: Playwright renames
// every download to a random id without extension, which would hide the file type from OakShield.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtemp, rm, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { startLab } from '../lab/server.mjs';
import { findChromium } from '../../scripts/find-chromium.mjs';
import { launchRaw, clickCenter } from './cdp.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let lab;
let browser;
let sw;
let dlDir;

async function waitFor(fn, timeout = 8000) {
  const end = Date.now() + timeout;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error('waitFor timed out');
    await sleep(150);
  }
}

before(async () => {
  lab = await startLab();
  dlDir = await mkdtemp(join(tmpdir(), 'oakshield-dl-'));
  browser = await launchRaw(findChromium(), join(root, 'extension'), [], {
    prefs: { download: { default_directory: dlDir, prompt_for_download: false, directory_upgrade: true } },
  });
  sw = await browser.serviceWorker();
  await waitFor(() => sw.evaluate('chrome.scripting.getRegisteredContentScripts().then((s) => s.length > 0)'));
});

after(async () => {
  sw?.close();
  await browser?.close();
  lab?.server.closeAllConnections();
  lab?.server.close();
  await rm(dlDir, { recursive: true, force: true }).catch(() => {});
});

// Downloads whose file name (or, for cancelled ones, URL) contains `name`.
const downloads = (name) => sw.evaluate(`chrome.downloads.search({}).then((l) => l
  .filter((d) => d.filename.endsWith(${JSON.stringify(name)}) || d.url.endsWith(${JSON.stringify('/' + name)}))
  .map((d) => ({ state: d.state, error: d.error || '', byExt: d.byExtensionId || '' })))`);
const blockLog = () => sw.evaluate(`chrome.storage.session.get('oakTabBlocks').then((r) =>
  Object.entries(r.oakTabBlocks || {}).flatMap(([tab, v]) => v.log.map((e) => ({ ...e, tab: Number(tab) }))))`);
const entryFor = async (file) => (await blockLog()).find((e) => e.file === file);

// One tab per download: Chromium holds a second download from the same page for a permission.
async function clickIn(page, selector) {
  const tab = await browser.open(`${lab.same}/${page}`);
  await sleep(600);
  await clickCenter(tab, selector);
  return tab;
}

test('downloads: a program you click is downloaded', { timeout: 30000 }, async () => {
  const tab = await clickIn('downloads.html', '#exe');
  const [d] = await waitFor(async () => { const l = await downloads('setup.exe'); return l[0]?.state === 'complete' && l; });
  assert.equal(d.state, 'complete');
  assert.ok((await readdir(dlDir)).includes('setup.exe'));
  assert.equal(await entryFor('setup.exe'), undefined);
  tab.close();
});

test('downloads: harmless files are never held', { timeout: 30000 }, async () => {
  const tab = await clickIn('downloads.html', '#pdf');
  await waitFor(async () => (await downloads('manual.pdf'))[0]?.state === 'complete');
  tab.close();
});

test('downloads: program download without a click is cancelled, "Download anyway" brings it back', { timeout: 40000 }, async () => {
  const tab = await browser.open(`${lab.same}/download-auto.html`);
  const entry = await waitFor(() => entryFor('player.exe'));
  assert.equal(entry.reason, 'download-no-click');
  assert.equal(entry.kind, 'download');
  const [d] = await waitFor(async () => { const l = await downloads('player.exe'); return l[0]?.state === 'interrupted' && l; });
  assert.equal(d.error, 'USER_CANCELED');
  assert.ok(!(await readdir(dlDir)).includes('player.exe'), 'nothing written to the folder');

  // "Download anyway" (same message as the notice / popup button).
  const ui = await browser.open(`chrome-extension://${browser.extId}/options/options.html`);
  await sleep(500);
  const res = await ui.evaluate(`chrome.runtime.sendMessage({ type: 'oak:allowOnce', tabId: ${entry.tab}, id: ${JSON.stringify(entry.id)} })`);
  assert.deepEqual(res, { ok: true });
  await waitFor(async () => (await downloads('player.exe')).some((x) => x.state === 'complete' && x.byExt === browser.extId));
  ui.close();
  tab.close();
});

test('downloads: disguised types, HTML smuggling and fake updates are cancelled even after a click', { timeout: 40000 }, async () => {
  const cases = [
    ['downloads.html', '#double', 'invoice.pdf.exe', 'double-extension'],
    ['downloads.html', '#blob', 'update.exe', 'html-smuggling'],
    ['fake-update.html', '#dl', 'ChromeUpdate.exe', 'fake-update'],
    ['fake-update.html', '#zip', 'ChromeSetup.zip', 'fake-update'],
  ];
  for (const [page, sel, file, reason] of cases) {
    const tab = await clickIn(page, sel);
    const entry = await waitFor(() => entryFor(file));
    assert.equal(entry.reason, reason, file);
    assert.ok(!(await readdir(dlDir)).includes(file), `${file} not saved`);
    tab.close();
  }
});

test('downloads: the switch turns it off', { timeout: 30000 }, async () => {
  await sw.evaluate(`chrome.storage.local.set({ toggles: { downloads: false, fakeUpdate: false } }).then(() => true)`);
  await sleep(300);
  const tab = await clickIn('downloads.html', '#double');
  await waitFor(async () => (await downloads('invoice.pdf.exe')).some((x) => x.state === 'complete'));
  await sw.evaluate(`chrome.storage.local.remove('toggles').then(() => true)`);
  tab.close();
});
