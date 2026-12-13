// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: loads the unpacked extension into Chromium and runs it against the attack lab.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, clickCenter, waitFor } from './harness.mjs';

let h;
const run = (...a) => h.run(...a);
const setSiteModes = (...a) => h.setSiteModes(...a);
const blockLogFor = (...a) => h.blockLogFor(...a);

before(async () => { h = await launch(); });
after(async () => { await h?.close(); });
// ---- must be blocked ----------------------------------------------------------------------------
const blockedCases = [
  ['doc-listener.html', 'document-level ad listener'],
  ['overlay-div.html', 'invisible overlay with click handler'],
  ['overlay-anchor.html', 'invisible full-page link'],
  ['iframe-trick.html', 'fresh iframe contentWindow.open'],
  ['iframe-frames.html', 'fresh iframe reached through frames[]'],
  ['synthetic-anchor.html', 'detached link clicked from code'],
  ['synthetic-dispatch.html', 'synthetic click event on hidden link'],
  ['form-blank.html', 'form.submit() into new window'],
  ['href-swap.html', 'href swapped on mousedown (native link, background guard)'],
  ['doc-open.html', 'document.open(url, name, features)'],
  ['blank-then-ad.html', 'about:blank popup pointed at an ad'],
];

for (const [name, label] of blockedCases) {
  test(`blocks: ${label}`, { timeout: 20000 }, async () => {
    const r = await run(name, (p) => clickCenter(p, '#go'));
    assert.equal(r.alive, 0, `unexpected popup(s): ${r.urls.join(', ')}`);
    await r.page.close();
  });
}

test('blocks: faint-tinted trap layer armed by a first click (link, target=_blank)', { timeout: 30000 }, async () => {
  const r = await run('overlay-faint.html', async (p) => {
    await clickCenter(p, '#arm');
    await p.waitForTimeout(200);
    await p.mouse.click(500, 400);
  });
  assert.equal(r.alive, 0, `unexpected popup(s): ${r.urls.join(', ')}`);
  await r.page.close();
});

test('after blocking a trap click, the invisible layer is removed so the next click reaches the page', { timeout: 30000 }, async () => {
  const r = await run('overlay-faint.html', async (p) => {
    await p.evaluate(() => {
      window.__plays = 0;
      document.getElementById('go').addEventListener('click', () => { window.__plays++; });
    });
    await clickCenter(p, '#arm');
    await p.waitForTimeout(200);
    await clickCenter(p, '#go'); // lands on the trap: blocked
    await p.waitForTimeout(1500);
    await clickCenter(p, '#go'); // must now reach the real button
    // The page switches the same trap on again: it must stay hidden, clicks keep reaching the page.
    await clickCenter(p, '#arm');
    await p.waitForTimeout(300);
    await clickCenter(p, '#go');
    await p.waitForTimeout(500);
  });
  assert.equal(r.alive, 0, `unexpected popup(s): ${r.urls.join(', ')}`);
  assert.equal(await r.page.evaluate(() => getComputedStyle(document.getElementById('trap')).display), 'none');
  assert.equal(await r.page.evaluate(() => window.__plays), 2, 'clicks after the first should reach the button');
  const log = await blockLogFor(r.page);
  assert.equal(log.count, 1, 'only the first click was a trap');
  await r.page.close();
});

test('allows: big visible banner link to another site', { timeout: 30000 }, async () => {
  const r = await run('banner-link.html', (p) => clickCenter(p, '#go'));
  assert.equal(r.alive, 1);
  await r.page.close();
});

test('blocks: script popup to a same-site page that then jumps to another site ("/go" trick)', { timeout: 30000 }, async () => {
  const r = await run('popup-redirect-script.html', (p) => clickCenter(p, '#go'), { wait: 3000 });
  assert.equal(r.alive, 0, `popup survived: ${r.urls.join(', ')}`);
  await waitFor(async () => ((await blockLogFor(r.page)) || {}).count >= 1, 3000);
  const log = await blockLogFor(r.page);
  assert.equal(log.log[0].reason, 'popup-redirect');
  assert.ok(log.log[0].url.endsWith('/ad.html'), log.log[0].url);
  await r.page.close();
});

test('allows: a real link to a same-site page that redirects elsewhere (the user chose it)', { timeout: 30000 }, async () => {
  const r = await run('popup-redirect-link.html', (p) => clickCenter(p, '#go'), { wait: 3000 });
  assert.equal(r.alive, 1);
  await r.page.close();
});

test('blocks: popup without any click', { timeout: 30000 }, async () => {
  const r = await run('no-gesture.html', async () => {}, { wait: 1200 });
  assert.equal(r.alive, 0);
  await r.page.close();
});

test('blocked window.open returns a stand-in window (no fallback redirect) and is logged', { timeout: 30000 }, async () => {
  const r = await run('doc-listener.html', (p) => clickCenter(p, '#go'));
  assert.equal(r.alive, 0);
  assert.equal(r.title, 'returned-window');
  assert.ok(r.url.endsWith('/doc-listener.html'), 'page must not be redirected');
  await waitFor(async () => ((await blockLogFor(r.page)) || {}).count >= 1, 3000);
  const log = await blockLogFor(r.page);
  assert.equal(log.log[0].reason, 'cross-site-popup');
  assert.ok(log.log[0].url.endsWith('/ad.html'));
  await r.page.close();
});

test('blocks: tab-under (original tab is sent back)', { timeout: 30000 }, async () => {
  const r = await run('tab-under.html', (p) => clickCenter(p, '#go'), { wait: 2500 });
  assert.ok(r.url.endsWith('/tab-under.html'), `original tab ended on ${r.url}`);
  assert.ok(r.urls.every((u) => !u.includes('/ad.html')), `ad opened: ${r.urls}`);
  await r.page.close();
});

// ---- must be allowed ----------------------------------------------------------------------------
test('allows: normal link with target=_blank to another site', { timeout: 30000 }, async () => {
  const r = await run('link-blank.html', (p) => clickCenter(p, '#go'));
  assert.equal(r.alive, 1);
  assert.ok(r.urls[0].endsWith('/target.html'));
  await r.page.close();
});

test('allows: middle-click on a link', { timeout: 30000 }, async () => {
  const r = await run('link-blank.html', (p) => clickCenter(p, '#go', 'middle'));
  assert.equal(r.alive, 1);
  await r.page.close();
});

test('allows: same-site popup from a button', { timeout: 30000 }, async () => {
  const r = await run('same-site-open.html', (p) => clickCenter(p, '#go'));
  assert.equal(r.alive, 1);
  await r.page.close();
});

test('allows (smart): same-site popup from a document listener', { timeout: 30000 }, async () => {
  const r = await run('same-site-doc.html', (p) => clickCenter(p, '#go'));
  assert.equal(r.alive, 1);
  await r.page.close();
});

// ---- site modes ---------------------------------------------------------------------------------
test('strict mode: same-site popup from a document listener is blocked', { timeout: 30000 }, async () => {
  await setSiteModes({ localhost: 'strict' }, ['oak-main', 'oak-main-strict']);
  try {
    const r = await run('same-site-doc.html', (p) => clickCenter(p, '#go'));
    assert.equal(r.alive, 0, `unexpected popup(s): ${r.urls.join(', ')}`);
    await r.page.close();
  } finally {
    await setSiteModes({}, ['oak-main']);
  }
});

test('off mode: the site may open popups', { timeout: 30000 }, async () => {
  await setSiteModes({ localhost: 'off' }, ['oak-main']);
  try {
    const r = await run('doc-listener.html', (p) => clickCenter(p, '#go'));
    assert.equal(r.alive, 1);
    await r.page.close();
  } finally {
    await setSiteModes({}, ['oak-main']);
  }
});

// ---- same-tab redirects (phase 2) --------------------------------------------------------------
const stays = (r, name) => assert.ok(r.url.endsWith('/' + name), `tab was sent to ${r.url}`);

test('blocks redirect: click on page text sends the tab to another site', { timeout: 30000 }, async () => {
  const r = await run('redirect-hijack.html', (p) => clickCenter(p, '#go'));
  stays(r, 'redirect-hijack.html');
  await waitFor(async () => ((await blockLogFor(r.page)) || {}).count >= 1, 3000);
  const log = await blockLogFor(r.page);
  assert.equal(log.log[0].reason, 'click-hijack');
  assert.equal(log.log[0].kind, 'redirect');
  await r.page.close();
});

test('blocks redirect: invisible same-tab link over the page', { timeout: 30000 }, async () => {
  const r = await run('redirect-overlay.html', (p) => clickCenter(p, '#go'));
  stays(r, 'redirect-overlay.html');
  await r.page.close();
});

test('blocks redirect: same-tab link swapped on mousedown', { timeout: 30000 }, async () => {
  const r = await run('redirect-swap.html', (p) => clickCenter(p, '#go'));
  stays(r, 'redirect-swap.html');
  await r.page.close();
});

test('allows redirect: normal link to another site', { timeout: 30000 }, async () => {
  const r = await run('redirect-link.html', (p) => clickCenter(p, '#go'));
  assert.ok(r.url.endsWith('/target.html') && r.url.startsWith(h.lab.cross), r.url);
  await r.page.close();
});

test('allows redirect (smart): button handler going to another site', { timeout: 30000 }, async () => {
  const r = await run('redirect-button.html', (p) => clickCenter(p, '#go'));
  assert.ok(r.url.endsWith('/target.html'), r.url);
  await r.page.close();
});

test('allows redirect: automatic redirect without a click (out of scope)', { timeout: 30000 }, async () => {
  const r = await run('redirect-auto.html', async () => {}, { wait: 1500 });
  assert.ok(r.url.endsWith('/target.html'), r.url);
  await r.page.close();
});

// The background-only backstop is tested in backstop.test.mjs (raw CDP, see cdp.mjs for why).
