// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: loads into a named frame of the page are not popups (Google account menu, 3-D Secure).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, waitFor, sleep } from './harness.mjs';

let h;
before(async () => { h = await launch(); });
after(async () => { await h?.close(); });

const frameUrl = (page, name) => (page.frames().find((f) => f.name() === name) || {}).url?.() || '';
const reasons = async (page) => ((await h.blockLogFor(page)) || { log: [] }).log.map((e) => e.reason);

async function open() {
  const page = await h.context.newPage();
  await page.goto(`${h.lab.same}/named-frame.html`);
  await page.waitForLoadState('load');
  await waitFor(() => frameUrl(page, 'side').endsWith('/target.html'));
  return page;
}

// Runs `fn` in the page (no click) and expects the "side" frame to load ?via=<via>, no window.
async function expectInFrame(page, via, fn) {
  const before = h.context.pages().length;
  await fn();
  await waitFor(() => frameUrl(page, 'side').includes('via=' + via), 5000);
  await sleep(300);
  assert.equal(h.context.pages().length, before, via + ': no new window');
}

for (const mode of ['smart', 'strict', 'ask']) {
  test(`named frame (${mode}): window.open, document.open, forms and links load into the frame`, { timeout: 60000 }, async () => {
    const modes = mode === 'smart' ? {} : { localhost: mode, '127.0.0.1': mode };
    await h.setSiteModes(modes, mode === 'smart' ? ['oak-main'] : ['oak-main', 'oak-main-' + mode]);
    const page = await open();
    await expectInFrame(page, 'open', () => page.evaluate(() => { window.openIn('side'); }));
    await expectInFrame(page, 'docopen', () => page.evaluate(() => { window.docOpenIn('side'); }));
    await expectInFrame(page, 'form', () => page.evaluate(() => window.submitIn()));
    await page.evaluate(() => { document.querySelector('#form input').value = 'requestsubmit'; });
    await expectInFrame(page, 'requestsubmit', () => page.evaluate(() => window.requestSubmitIn()));
    await expectInFrame(page, 'link', () => page.evaluate(() => window.clickLink()));
    // From a cross-origin frame into its sibling (named access across origins).
    const caller = page.frames().find((f) => f.url().includes('named-frame-caller'));
    await expectInFrame(page, 'sibling', () => caller.evaluate(() => { window.openSibling(); }));
    // Frame names are case-sensitive.
    await page.evaluate(() => { window.openIn('MixedCase', 'mixed'); });
    await waitFor(() => frameUrl(page, 'MixedCase').includes('via=mixed'), 5000);
    assert.deepEqual(await reasons(page), [], 'nothing was blocked');
    await page.close();
  });
}

test('named frame: a name no frame has, a wrong case or _top are still judged (blocked without a click)', { timeout: 30000 }, async () => {
  await h.setSiteModes({}, ['oak-main']);
  const page = await open();
  const before = h.context.pages().length;
  for (const name of ['nosuch', 'mixedcase', '_top', '_blank']) await page.evaluate((n) => { window.openIn(n, n); }, name);
  await sleep(800);
  assert.equal(h.context.pages().length, before);
  assert.equal(page.url(), `${h.lab.same}/named-frame.html`);
  assert.equal((await reasons(page)).length, 4);
  await page.close();
});

test('named frame: a frame faking its name does not let a popup through', { timeout: 30000 }, async () => {
  await h.setSiteModes({}, ['oak-main']);
  const page = await open();
  const before = h.context.pages().length;
  const r = await page.evaluate(() => { const w = window.fakeName(); return typeof w === 'string' ? w : 'opened'; });
  await sleep(1000);
  assert.equal(h.context.pages().length, before, 'no popup survives (' + r + ')');
  assert.ok((await reasons(page)).length >= 1, 'reported as blocked');
  await page.close();
});
