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
import { launchRaw, clickCenter, connect } from './cdp.mjs';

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

// ---- "Ask before downloading" (default: only programs) -------------------------------------------

const setAsk = async (value) => {
  await sw.evaluate(value ? `chrome.storage.local.set({ downloadAsk: ${JSON.stringify(value)} }).then(() => true)`
    : `chrome.storage.local.remove(['downloadAsk', 'toggles']).then(() => true)`);
  await sleep(200);
};
const askTarget = async () => (await browser.list()).find((x) => x.type === 'page' && x.url.includes('/ask/ask.html'));
// The question window (a small OakShield window), connected over CDP.
async function askWindow() {
  const t = await waitFor(askTarget, 8000);
  const c = connect(t.webSocketDebuggerUrl);
  await c.ready;
  c.targetId = t.id;
  await waitFor(() => c.evaluate(`document.querySelectorAll('.ask').length > 0`), 5000);
  return c;
}
const askFiles = (w) => w.evaluate(`[...document.querySelectorAll('.ask .file')].map((e) => e.textContent).sort().join(',')`);
const askText = (w) => w.evaluate(`document.body.innerText`);
function answer(w, file, allow) {
  return w.evaluate(`(() => {
    const li = [...document.querySelectorAll('.ask')].find((l) => l.querySelector('.file').textContent === ${JSON.stringify(file)});
    li.querySelector(${JSON.stringify(allow ? 'button.primary' : '.acts button:not(.primary)')}).click();
    return true;
  })()`);
}
async function closeAskWindow() {
  const t = await askTarget();
  if (t) await browser.closeTarget(t.id);
  await waitFor(async () => !(await askTarget()), 5000);
}
// Deletes what earlier tests saved, so "not in the folder" checks only see this test's files.
const cleanDownloads = () => sw.evaluate(`chrome.downloads.search({ state: 'complete' })
  .then((l) => Promise.all(l.map((d) => chrome.downloads.removeFile(d.id).catch(() => {}))))
  .then(() => chrome.downloads.erase({})).then(() => true)`);
// The window's inner height and its content's height (the window takes the height of what it shows).
const sizes = async (w) => { await sleep(500); return w.evaluate(`chrome.windows.getCurrent().then((x) => ({ win: x.height, outer: outerHeight, avail: screen.availHeight, inner: innerHeight, body: Math.ceil(document.body.getBoundingClientRect().height) }))`); };
const state = async (name) => (await downloads(name)).map((d) => d.state + (d.error ? ':' + d.error : '')).join(',');

test('ask: a program you click is asked about; "Download" lets that same download go on', { timeout: 40000 }, async () => {
  const t0 = Date.now();
  const tab = await clickIn('downloads.html', '#exe');
  const w = await askWindow();
  // Read and answer at once: the browser only waits a few seconds (download-ask.js HOLD_MS).
  const [files, text, held] = await Promise.all([askFiles(w), askText(w), state('setup.exe')]);
  assert.equal(held, 'in_progress', 'held while asking');
  assert.ok(!(await readdir(dlDir)).includes('setup.exe'), 'nothing saved before the answer');
  await answer(w, 'setup.exe', true);
  const answeredAfter = Date.now() - t0;
  assert.equal(files, 'setup.exe');
  assert.match(text, /Download this file\?/);
  assert.match(text, new RegExp(`From: ${new URL(lab.same).host}`));
  assert.doesNotMatch(text, /Page:/, 'same site as the file: not repeated');
  assert.match(text, /It is a program/);
  const done = await waitFor(async () => (await downloads('setup.exe')).find((x) => x.state === 'complete'), 10000);
  assert.equal(done.byExt, '', `the same download, not a second one (answered after ${answeredAfter} ms)`);
  assert.equal((await downloads('setup.exe')).length, 1);
  await waitFor(async () => !(await askTarget()), 5000); // nothing left to answer: the window closes
  w.close();
  tab.close();
});

test('ask: a program that starts by itself is asked about; "Cancel" stops it', { timeout: 30000 }, async () => {
  const tab = await browser.open(`${lab.same}/download-auto.html`);
  const w = await askWindow();
  assert.equal(await askFiles(w), 'player.exe');
  await answer(w, 'player.exe', false);
  await waitFor(async () => (await state('player.exe')) === 'interrupted:USER_CANCELED');
  assert.ok(!(await readdir(dlDir)).includes('player.exe'), 'nothing written to the folder');
  await waitFor(async () => !(await askTarget()), 5000);
  w.close();
  tab.close();
  await cleanDownloads();
});

test('ask: no answer in time stops the download; the question stays and "Download" asks for it again', { timeout: 40000 }, async () => {
  const tab = await browser.open(`${lab.same}/download-auto.html`);
  const w = await askWindow();
  await waitFor(async () => (await state('player.exe')) === 'interrupted:USER_CANCELED', 15000);
  assert.ok(!(await readdir(dlDir)).includes('player.exe'), 'not saved without an answer');
  await waitFor(() => w.evaluate(`!!document.querySelector('.ask .stopped')`), 5000);
  await answer(w, 'player.exe', true);
  await waitFor(async () => (await downloads('player.exe')).some((x) => x.state === 'complete' && x.byExt === browser.extId));
  await waitFor(async () => /Downloading again/.test(await askText(w)), 5000);
  await closeAskWindow();
  w.close();
  tab.close();
  await cleanDownloads();
});

test('ask: a page that hides its address is still asked about; two pages wait in one window; closing it cancels both', { timeout: 40000 }, async () => {
  const a = await browser.open(`${lab.same}/download-noreferrer.html`);
  const w = await askWindow();
  assert.equal(await askFiles(w), 'hidden.exe');
  assert.doesNotMatch(await askText(w), /Page:/, 'the page is unknown');
  const one = await sizes(w);
  assert.ok(Math.abs(one.inner - one.body) <= 4, `fits one question: ${JSON.stringify(one)}`);
  const b = await browser.open(`${lab.same}/download-auto.html`);
  await waitFor(async () => (await askFiles(w)) === 'hidden.exe,player.exe', 5000);
  assert.match(await askText(w), /Download these 2 files\?/);
  const two = await sizes(w);
  // Taller with two, up to 85 % of the screen (the test screen is small: 600 px); past that it scrolls.
  const capped = two.win >= Math.round(two.avail * 0.85) - 2;
  assert.ok(two.inner > one.inner + 40 && (capped || Math.abs(two.inner - two.body) <= 4), `grows with two: ${JSON.stringify(two)}`);
  await closeAskWindow();
  await waitFor(async () => (await state('hidden.exe')) === 'interrupted:USER_CANCELED' && (await state('player.exe')) === 'interrupted:USER_CANCELED');
  w.close();
  a.close();
  b.close();
  await cleanDownloads();
});

test('ask: harmless files are never held with "Only programs"; "All files" asks about them too', { timeout: 30000 }, async () => {
  let tab = await clickIn('downloads.html', '#pdf');
  await waitFor(async () => (await downloads('manual.pdf'))[0]?.state === 'complete');
  assert.equal(await askTarget(), undefined);
  tab.close();
  await cleanDownloads();

  await setAsk('all');
  tab = await clickIn('downloads.html', '#pdf');
  const w = await askWindow();
  assert.equal(await askFiles(w), 'manual.pdf');
  assert.doesNotMatch(await askText(w), /It is a program/);
  await answer(w, 'manual.pdf', true);
  await waitFor(async () => (await downloads('manual.pdf'))[0]?.state === 'complete');
  w.close();
  tab.close();
  await setAsk(null);
  await cleanDownloads();
});

test('"Never": a program you click downloads at once; one that starts by itself is stopped, "Download anyway" brings it back', { timeout: 40000 }, async () => {
  await setAsk('never');
  let tab = await clickIn('downloads.html', '#exe');
  await waitFor(async () => (await downloads('setup.exe')).some((x) => x.state === 'complete'));
  assert.equal(await askTarget(), undefined);
  tab.close();

  tab = await browser.open(`${lab.same}/download-auto.html`);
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
  await setAsk(null);
  await cleanDownloads();
});

test('"Never": a click on another site does not count for the page it leads to', { timeout: 40000 }, async () => {
  await setAsk('never');
  const tab = await browser.open(`${lab.same}/download-from-other-site.html`);
  await sleep(600);
  await clickCenter(tab, '#go'); // localhost → 127.0.0.1, which then downloads by itself
  // The block recorded for the other site's page (127.0.0.1), not an earlier one.
  const entry = await waitFor(async () => (await blockLog()).find((e) => e.file === 'player.exe' && e.url.includes('127.0.0.1')), 10000);
  assert.equal(entry.reason, 'download-no-click');
  assert.ok(!(await readdir(dlDir)).includes('player.exe'));
  tab.close();
  await setAsk(null);
  await cleanDownloads();
});

test('updating from 1.7 with "Dangerous downloads" off: never asked, disguised files still blocked', { timeout: 40000 }, async () => {
  await sw.evaluate(`chrome.storage.local.remove('downloadAsk').then(() => chrome.storage.local.set({ toggles: { downloads: false } })).then(() => true)`);
  await sleep(300);
  let tab = await clickIn('downloads.html', '#exe');
  await waitFor(async () => (await downloads('setup.exe')).some((x) => x.state === 'complete'));
  assert.equal(await askTarget(), undefined);
  tab.close();
  tab = await clickIn('downloads.html', '#double');
  assert.equal((await waitFor(() => entryFor('invoice.pdf.exe'))).reason, 'double-extension');
  tab.close();
  await setAsk(null);
  await cleanDownloads();
});

test('downloads: disguised types, HTML smuggling and fake updates are cancelled even after a click, without asking', { timeout: 40000 }, async () => {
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
  assert.equal(await askTarget(), undefined);
});
