// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: the popup header logo takes the colour of the site's mode, like the toolbar icon.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, waitFor } from './harness.mjs';

let h;
before(async () => { h = await launch(); });
after(async () => {
  await h?.storage(() => chrome.storage.local.remove(['siteModes', 'defaultMode']));
  await h?.close();
});

const logo = (popup) => popup.evaluate(() => new URL(document.getElementById('brand-logo').src).pathname);

test('popup: the header logo follows the site mode', { timeout: 40000 }, async () => {
  await h.storage(() => chrome.storage.local.remove(['siteModes', 'defaultMode']));
  const site = await h.context.newPage();
  await site.goto(`${h.lab.same}/target.html`);
  // The popup acts on the active tab: open it, bring the site to the front, reload the popup.
  const popup = await h.context.newPage();
  await popup.goto(new URL('/popup/popup.html', h.sw.url()).href);
  await site.bringToFront();
  await popup.reload();
  await popup.locator('#main').waitFor({ state: 'visible', timeout: 5000 });

  assert.equal(await logo(popup), '/icons/state/smart-64.png');
  for (const mode of ['strict', 'ask', 'off', 'smart']) {
    await popup.click(`#modes button[data-mode="${mode}"]`);
    await waitFor(async () => (await logo(popup)) === `/icons/state/${mode}-64.png`);
  }
  // The image really loads (the file exists in the package).
  assert.equal(await popup.evaluate(() => {
    const img = document.getElementById('brand-logo');
    return img.complete && img.naturalWidth === 64;
  }), true);
  await popup.close();
  await site.close();
});
