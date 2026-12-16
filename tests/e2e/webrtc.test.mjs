// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: the WebRTC switch really changes what a page can see, and its "Check" button (run in an
// open web page, where the browser applies the setting) says so.
// The "privacy" permission is optional and needs a user prompt, so this test loads a copy of the
// extension where it is granted at install.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, cp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { launch, waitFor, extPath } from './harness.mjs';

let h;
let dir;
let optionsUrl;
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'oakshield-webrtc-'));
  // _metadata is Chromium's cache of the unpacked extension: another test's browser may be writing it.
  await cp(extPath, dir, { recursive: true, filter: (src) => basename(src) !== '_metadata' });
  const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
  manifest.permissions.push('privacy');
  await writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest));
  h = await launch({ extension: dir });
  optionsUrl = new URL('/options/options.html#protection', h.sw.url()).href;
});
after(async () => {
  await h?.close();
  if (dir) await rm(dir, { recursive: true, force: true });
});

const policy = () => h.sw.evaluate(async () => (await chrome.privacy.network.webRTCIPHandlingPolicy.get({})).value);

async function check(page) {
  await page.click('#webrtc-check-button');
  await waitFor(async () => !(await page.locator('#webrtc-check-button').isDisabled()), 15000);
  const text = await page.locator('#webrtc-check-result').textContent();
  const cls = await page.locator('#webrtc-check-result').getAttribute('class');
  return { text, protected: /\bok\b/.test(cls) };
}

test('webrtc: the switch hides the network connections, and "Check" shows it', { timeout: 60000 }, async (t) => {
  const page = await h.context.newPage();
  await page.goto(optionsUrl);
  await page.waitForSelector('#webrtc-check-button');

  // No web page open: it says how to run the check.
  const none = await check(page);
  assert.match(none.text, /^Open any website/);

  const site = await h.context.newPage();
  await site.goto(h.lab.same + '/');

  // Off: what any website sees by default (skipped where the machine has no network at all).
  const before = await check(page);
  assert.match(before.text, /Protected|Not protected/);
  if (before.protected) t.diagnostic('no network connection visible even without the switch');
  else assert.match(before.text, /^⚠ Not protected/);

  // On: OakShield applies "default public interface only"; a page sees nothing.
  await h.storage(() => chrome.storage.local.set({ toggles: { webrtc: true } }));
  await waitFor(async () => (await policy()) === 'default_public_interface_only');
  const on = await check(page);
  assert.equal(on.protected, true, on.text);
  assert.match(on.text, /^✓ Protected: .*\(checked on localhost\)\.$/);

  // Off again: the browser's own value is back.
  await h.storage(() => chrome.storage.local.set({ toggles: { webrtc: false } }));
  await waitFor(async () => (await policy()) === 'default');
  const after = await check(page);
  assert.equal(after.protected, before.protected, after.text);

  // Switch off, but the browser setting already protects (here set directly, as Brave's own setting
  // would): the result says who protects.
  await h.sw.evaluate(() => chrome.privacy.network.webRTCIPHandlingPolicy.set({ value: 'default_public_interface_only' }));
  const byBrowser = await check(page);
  assert.match(byBrowser.text, /^✓ Protected by your browser: .*\(checked on localhost\)/);
  await h.sw.evaluate(() => chrome.privacy.network.webRTCIPHandlingPolicy.clear({}));
  await site.close();
  await page.close();
});
