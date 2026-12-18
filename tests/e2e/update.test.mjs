// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: an update keeps every setting. A copy of the extension is loaded, the settings are
// changed the way the user changes them, then the copy gets a higher version and is reloaded: the
// browser treats that as an update (runtime.onInstalled, reason "update").
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, extPath, waitFor } from './harness.mjs';

let h;
let copy;
let manifestPath;

async function setVersion(version) {
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  manifest.version = version;
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2));
}

before(async () => {
  copy = join(await mkdtemp(join(tmpdir(), 'oakshield-update-')), 'extension');
  await cp(extPath, copy, { recursive: true, filter: (src) => !src.includes('_metadata') });
  manifestPath = join(copy, 'manifest.json');
  await setVersion('1.0.0');
  h = await launch({ extension: copy });
});
after(async () => {
  await h?.close();
  if (copy) await rm(join(copy, '..'), { recursive: true, force: true }).catch(() => {});
});

// Settings messages are only accepted from the extension's own pages.
async function send(page, msg) {
  const res = await page.evaluate((m) => chrome.runtime.sendMessage(m), msg);
  assert.ok(res && !res.error, `${msg.type}: ${res && res.error}`);
  return res;
}

const SETTINGS = ['defaultMode', 'siteModes', 'noticeMode', 'noticeMuted', 'allowedDestinations', 'toggles',
  'autoOverlay', 'userBlocked', 'phishingTrusted', 'httpsExceptions'];

test('update: every setting survives an update to a new version', { timeout: 60000 }, async () => {
  assert.equal(await h.sw.evaluate(() => chrome.runtime.getManifest().version), '1.0.0');
  const page = await h.context.newPage();
  await page.goto(new URL('/options/options.html', h.sw.url()).href);

  // The user's choices, through the same messages the popup and the settings page send.
  await send(page, { type: 'oak:setDefaultMode', mode: 'ask' });
  await send(page, { type: 'oak:setMode', site: 'example.com', mode: 'strict' });
  await send(page, { type: 'oak:setMode', site: 'news.example.org', mode: 'off' });
  await send(page, { type: 'oak:setNoticeMode', noticeMode: 'all' });
  await send(page, { type: 'oak:setMuted', site: 'muted.example', muted: true });
  await send(page, { type: 'oak:setToggle', key: 'cosmetic', value: false });
  await send(page, { type: 'oak:setToggle', key: 'httpsUpgrade', value: false });
  await send(page, { type: 'oak:setAutoOverlay', site: 'overlay.example', on: true });
  await send(page, { type: 'oak:setUserBlocked', site: 'bad-site.example', on: true });
  // Allowed destinations are added from a notice's "Allow always"; written as that code stores them.
  await h.storage(() => chrome.storage.local.set({ allowedDestinations: { 'example.com': ['partner.example'] } }));
  await page.close();

  const read = (keys) => h.sw.evaluate((k) => chrome.storage.local.get(k), keys);
  const beforeUpdate = await read(SETTINGS);
  assert.equal(beforeUpdate.defaultMode, 'ask');
  assert.equal(beforeUpdate.siteModes['example.com'], 'strict');
  await waitFor(async () => (await h.registeredIds()).includes('oak-main-ask'));

  // The update: a higher version on disk, then the ↻ of chrome://extensions (developer mode on, as
  // for any unpacked extension). The browser handles it as an update: runtime.onInstalled with
  // reason "update" and the previous version.
  const id = new URL(h.sw.url()).host;
  await setVersion('1.0.1');
  const extensions = await h.context.newPage();
  await extensions.goto('chrome://extensions/');
  const call = (fn, arg) => extensions.evaluate(fn, arg);
  assert.equal(await call(() => new Promise((r) => chrome.developerPrivate.updateProfileConfiguration(
    { inDeveloperMode: true }, () => r(chrome.runtime.lastError?.message || 'ok')))), 'ok');
  assert.equal(await call((i) => new Promise((r) => chrome.developerPrivate.reload(
    i, { failQuietly: true }, () => r(chrome.runtime.lastError?.message || 'ok'))), id), 'ok');
  await extensions.close();
  // The reloaded worker: the one that answers with the new version.
  await waitFor(async () => {
    for (const w of h.context.serviceWorkers()) {
      if (!w.url().startsWith(`chrome-extension://${id}/`)) continue;
      if ((await w.evaluate(() => chrome.runtime.getManifest().version).catch(() => '')) === '1.0.1') { h.sw = w; return true; }
    }
    return false;
  }, 20000);

  // It really was an update: the "What's new" flag is raised only for one.
  await waitFor(async () => !!(await read('newsUpdate')).newsUpdate);
  assert.equal((await read('newsUpdate')).newsUpdate.version, '1.0.1');

  // Every setting is exactly as it was.
  assert.deepEqual(await read(SETTINGS), beforeUpdate);

  // And the extension uses them: the default guard is the Ask one, example.com keeps Strict.
  await waitFor(async () => JSON.stringify(await h.registeredIds()) === JSON.stringify(['oak-main-ask', 'oak-main-strict']));
  const options = await h.context.newPage();
  await options.goto(new URL('/options/options.html', h.sw.url()).href);
  const state = await send(options, { type: 'oak:getOptions' });
  assert.equal(state.version, '1.0.1');
  assert.equal(state.defaultMode, 'ask');
  assert.equal(state.siteModes['example.com'], 'strict');
  assert.equal(state.noticeMode, 'all');
  await options.close();
});
