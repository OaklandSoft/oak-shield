// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: the ClickFix clipboard warning follows the extension's interface language, not the
// page's preferred language (the user's Brave: interface in Spanish, web content language English).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, clickCenter, waitFor } from './harness.mjs';

let h;
before(async () => {
  // The harness starts with --lang=en-US; the later --lang=es sets the interface language only.
  // On Linux Chromium takes the interface language from LANGUAGE instead of --lang.
  h = await launch({ args: ['--lang=es'], env: { LANGUAGE: 'es' } });
  await h.context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: h.lab.same });
});
after(async () => { await h?.close(); });

test('clickfix: the clipboard warning is in the interface language (Spanish)', { timeout: 30000 }, async () => {
  assert.equal(await h.storage(() => chrome.i18n.getMessage('@@ui_locale')), 'es');
  await waitFor(async () => (await h.allRegistered()).some((s) => s.id === 'oak-safety' && s.js.includes('content/flags/lang-es.js')));
  const page = await h.context.newPage();
  await page.goto(`${h.lab.same}/clickfix.html`);
  assert.match(await page.evaluate(() => navigator.languages[0]), /^en/, 'the page language stays English');
  assert.equal(await page.evaluate(() => typeof globalThis.__oakLang), 'undefined', 'the flag is removed before page scripts run');
  await page.evaluate(() => navigator.clipboard.writeText('reset'));
  await clickCenter(page, '#write');
  await waitFor(async () => (await page.evaluate(() => navigator.clipboard.readText())) !== 'reset', 3000);
  const text = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(text, /^OakShield bloqueó un comando peligroso/);
  assert.doesNotMatch(text, /mshta|evil\.example/i);
  await page.close();
});
