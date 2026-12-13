// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: clickjacking protection of the on-page notice.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { launch, clickCenter, sleep, readNotice, waitNotice } from './harness.mjs';

let h;
before(async () => { h = await launch(); });
after(async () => { await h?.close(); });
beforeEach(async () => {
  await h.storage(() => chrome.storage.local.remove(['noticeMode', 'noticeMuted', 'noticeDismissals', 'allowedDestinations']));
});

// Centre of a notice button, without the harness's human-like wait.
async function buttonPoint(page, action) {
  const n = await waitNotice(page);
  const { model } = await n.cdp.send('DOM.getBoxModel', { nodeId: n.buttons[action] });
  await n.cdp.detach().catch(() => {});
  const q = model.border;
  return { x: (q[0] + q[2] + q[4] + q[6]) / 4, y: (q[1] + q[3] + q[5] + q[7]) / 4 };
}
async function opensTab(fn, ms = 1500) {
  const before = h.context.pages().length;
  await fn();
  await sleep(ms);
  const pages = h.context.pages();
  for (const p of pages.slice(before)) await p.close().catch(() => {});
  return pages.length > before;
}

test('clickjack: a click that lands as the notice appears is ignored', { timeout: 30000 }, async () => {
  const r = await h.run('clickjack.html', (p) => clickCenter(p, '#go'), { wait: 0 });
  const pt = await buttonPoint(r.page, 'once');
  // waitNotice returns as soon as the notice exists: this click comes well within 500 ms.
  assert.equal(await opensTab(() => r.page.mouse.click(pt.x, pt.y)), false);
  assert.ok(await readNotice(r.page).then((n) => { n?.cdp.detach(); return !!n; }), 'notice still there');
  // A deliberate click a moment later works.
  assert.equal(await opensTab(() => r.page.mouse.click(pt.x, pt.y)), true);
  await r.page.close();
});

test('clickjack: a see-through page popover over the notice → raised back, click ignored', { timeout: 30000 }, async () => {
  const r = await h.run('clickjack.html', (p) => clickCenter(p, '#go'), { wait: 0 });
  const pt = await buttonPoint(r.page, 'always');
  await sleep(700);
  await r.page.evaluate(() => window.decoy());
  await sleep(100);
  assert.equal(await opensTab(() => r.page.mouse.click(pt.x, pt.y)), false, 'the covered click must not count');
  assert.deepEqual((await h.storage(() => chrome.storage.local.get('allowedDestinations'))).allowedDestinations, undefined);
  // The notice is on top again; after the input delay a real click works.
  await sleep(600);
  assert.equal(await opensTab(() => r.page.mouse.click(pt.x, pt.y)), true);
  await r.page.close();
});
