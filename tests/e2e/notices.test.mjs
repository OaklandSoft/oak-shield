// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: the on-page notice (smart rules, grouping, allow once / always, dismiss, mute, modes).
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { launch, clickCenter, waitFor, sleep, readNotice, waitNotice, clickNotice } from './harness.mjs';

let h;
before(async () => { h = await launch(); });
after(async () => { await h?.close(); });

// Each test starts from default notice settings.
beforeEach(async () => {
  await h.storage(() => chrome.storage.local.remove(['noticeMode', 'noticeMuted', 'noticeDismissals', 'allowedDestinations']));
});

async function open(name) {
  const page = await h.context.newPage();
  await page.goto(`${h.lab.same}/${name}`);
  await page.waitForLoadState('load');
  return page;
}

async function expectNoNotice(page, ms = 1200) {
  await sleep(ms);
  const n = await readNotice(page);
  if (n) await n.cdp.detach().catch(() => {});
  assert.equal(n, null, 'no notice expected');
}

test('notice: a button that opens another site shows one notice with choices', { timeout: 30000 }, async () => {
  const r = await h.run('popup-button.html', (p) => clickCenter(p, '#go'), { wait: 300 });
  assert.equal(r.alive, 0, 'popup must be blocked');
  const n = await waitNotice(r.page);
  assert.match(n.text, /Popup blocked/);
  assert.match(n.text, /127\.0\.0\.1/);
  assert.deepEqual(Object.keys(n.buttons).sort(), ['always', 'dismiss', 'once']);
  await n.cdp.detach();
  await r.page.close();
});

test('notice: tricks stay silent (overlay, no click, click hijack)', { timeout: 40000 }, async () => {
  for (const name of ['overlay-anchor.html', 'no-gesture.html', 'redirect-hijack.html']) {
    const r = await h.run(name, (p) => (name === 'no-gesture.html' ? null : clickCenter(p, '#go')), { wait: 300 });
    assert.equal(r.alive, 0, name);
    await expectNoNotice(r.page);
    await r.page.close();
  }
});

test('notice: several blocks are grouped into one notice', { timeout: 30000 }, async () => {
  const r = await h.run('popup-multi.html', (p) => clickCenter(p, '#go'), { wait: 300 });
  assert.equal(r.alive, 0);
  await waitFor(async () => {
    const n = await readNotice(r.page);
    if (!n) return false;
    await n.cdp.detach().catch(() => {});
    return /×3/.test(n.text);
  }, 4000);
  const n = await readNotice(r.page);
  assert.equal(n.hosts, 1, 'exactly one notice element');
  assert.match(n.text, /\+1 more destinations/);
  await n.cdp.detach();
  await r.page.close();
});

test('notice: "Allow once" opens the blocked page in a new tab, next time it is blocked again', { timeout: 30000 }, async () => {
  const page = await open('popup-button.html');
  await clickCenter(page, '#go');
  const n = await waitNotice(page);
  const newTab = h.context.waitForEvent('page', { timeout: 5000 });
  await clickNotice(page, n, 'once');
  const tab = await newTab;
  await tab.waitForLoadState('load');
  assert.ok(tab.url().endsWith('/target.html') && tab.url().startsWith(h.lab.cross), tab.url());
  await tab.close();
  await expectNoNotice(page, 300);

  const r = await h.run('popup-button.html', (p) => clickCenter(p, '#go'));
  assert.equal(r.alive, 0, 'allow once must not become permanent');
  await r.page.close();
  await page.close();
});

test('notice: the page cannot see clicks on the notice', { timeout: 30000 }, async () => {
  // popup-button listens on the button only; count document-level clicks the page receives.
  const page = await open('popup-button.html');
  await page.evaluate(() => { window.__seen = 0; document.addEventListener('click', () => { window.__seen++; }, true); });
  await clickCenter(page, '#go');
  const n = await waitNotice(page);
  await clickNotice(page, n, 'dismiss');
  await sleep(300);
  assert.equal(await page.evaluate(() => window.__seen), 1, 'only the click on #go reached the page');
  await page.close();
});

test('notice: ✕ silences the rest of the page; 3 closes mute the site', { timeout: 60000 }, async () => {
  for (let i = 1; i <= 3; i++) {
    const page = await open('popup-button.html');
    await clickCenter(page, '#go');
    const n = await waitNotice(page);
    await clickNotice(page, n, 'dismiss');
    await sleep(300);
    await clickCenter(page, '#go');
    await expectNoNotice(page);
    const log = await h.blockLogFor(page);
    assert.equal(log.count, 2, 'blocks are still counted');
    await page.close();
  }
  const muted = await h.storage(async () => (await chrome.storage.local.get('noticeMuted')).noticeMuted);
  assert.ok(muted && muted.localhost, `site should be muted: ${JSON.stringify(muted)}`);
  const page = await open('popup-button.html');
  await clickCenter(page, '#go');
  await expectNoNotice(page);
  await page.close();
});

test('notice: "Always allow" opens it and lets this destination through on this site', { timeout: 40000 }, async () => {
  const page = await open('popup-button.html');
  await clickCenter(page, '#go');
  const n = await waitNotice(page);
  const newTab = h.context.waitForEvent('page', { timeout: 5000 });
  await clickNotice(page, n, 'always');
  await (await newTab).close();
  const allowed = await h.storage(async () => (await chrome.storage.local.get('allowedDestinations')).allowedDestinations);
  assert.deepEqual(allowed, { localhost: ['127.0.0.1'] });
  await page.close();

  const r = await h.run('popup-button.html', (p) => clickCenter(p, '#go'));
  assert.equal(r.alive, 1, 'allowed destination should open');
  assert.ok(r.urls[0].endsWith('/target.html'), r.urls[0]);
  await expectNoNotice(r.page, 200);
  await r.page.close();

  // Only on clicks: the same destination without a click is still blocked.
  const r2 = await h.run('no-gesture.html', async () => {}, { wait: 1200 });
  assert.equal(r2.alive, 0);
  await r2.page.close();
});

test('notice modes: "none" shows nothing, "all" also reports tricks', { timeout: 40000 }, async () => {
  await h.storage(() => chrome.storage.local.set({ noticeMode: 'none' }));
  let r = await h.run('popup-button.html', (p) => clickCenter(p, '#go'), { wait: 300 });
  assert.equal(r.alive, 0);
  await expectNoNotice(r.page);
  await r.page.close();

  await h.storage(() => chrome.storage.local.set({ noticeMode: 'all' }));
  r = await h.run('overlay-anchor.html', (p) => clickCenter(p, '#go'), { wait: 300 });
  assert.equal(r.alive, 0);
  const n = await waitNotice(r.page);
  assert.match(n.text, /Invisible box over the page/);
  await n.cdp.detach();
  await r.page.close();
});

test('strict mode: button redirect to another site is held with "Continue"', { timeout: 40000 }, async () => {
  await h.setSiteModes({ localhost: 'strict' }, ['oak-main', 'oak-main-strict']);
  try {
    const page = await open('redirect-button.html');
    await clickCenter(page, '#go');
    const n = await waitNotice(page);
    assert.match(n.text, /Redirect blocked/);
    assert.ok(page.url().endsWith('/redirect-button.html'), page.url());
    await clickNotice(page, n, 'once');
    await waitFor(() => page.url().endsWith('/target.html'), 5000);
    assert.ok(page.url().startsWith(h.lab.cross), page.url());
    await page.close();
  } finally {
    await h.setSiteModes({}, ['oak-main']);
  }
});

// ---- Ask mode: every new tab/window is held, even from the user's own click ---------------------
async function withAsk(fn) {
  await h.setSiteModes({ localhost: 'ask' }, ['oak-main', 'oak-main-ask']);
  try { await fn(); } finally { await h.setSiteModes({}, ['oak-main']); }
}

test('ask mode: a plain click on a target=_blank link is held and asks; "Allow once" opens it', { timeout: 40000 }, async () => {
  await withAsk(async () => {
    const page = await open('link-blank.html');
    const opened = [];
    const onPage = (p) => { if (p !== page) opened.push(p); };
    h.context.on('page', onPage);
    await clickCenter(page, '#go');
    const n = await waitNotice(page);
    h.context.off('page', onPage);
    assert.equal(opened.length, 0, 'link must not open by itself');
    assert.match(n.text, /Ask mode/);
    assert.deepEqual(Object.keys(n.buttons).sort(), ['always', 'dismiss', 'once']);
    const newTab = h.context.waitForEvent('page', { timeout: 5000 });
    await clickNotice(page, n, 'once');
    const tab = await newTab;
    await tab.waitForLoadState('load');
    assert.ok(tab.url().endsWith('/target.html'), tab.url());
    await tab.close();
    await page.close();
  });
});

test('ask mode: middle-click and Ctrl+click on a link open it directly', { timeout: 40000 }, async () => {
  await withAsk(async () => {
    let r = await h.run('link-blank.html', (p) => clickCenter(p, '#go', 'middle'));
    assert.equal(r.alive, 1, 'middle-click');
    await r.page.close();
    r = await h.run('link-blank.html', async (p) => {
      await p.keyboard.down('Control');
      await clickCenter(p, '#go');
      await p.keyboard.up('Control');
    });
    assert.equal(r.alive, 1, 'Ctrl+click');
    await r.page.close();
  });
});

test('ask mode: script popups from a button (same site or not) are held and ask', { timeout: 40000 }, async () => {
  await withAsk(async () => {
    for (const name of ['popup-button.html', 'same-site-open.html']) {
      const r = await h.run(name, (p) => clickCenter(p, '#go'), { wait: 300 });
      assert.equal(r.alive, 0, name);
      const n = await waitNotice(r.page);
      // Cross-site keeps its own reason ("Popup to another site"); same-site says "Ask mode".
      assert.match(n.text, name === 'same-site-open.html' ? /Ask mode/ : /Popup to another site/, name);
      assert.ok(n.buttons.once && n.buttons.always, `${name}: offers allow once / always`);
      await n.cdp.detach();
      await r.page.close();
    }
  });
});

test('ask mode: closing the question does not silence the next one; "Always allow" opens directly next time', { timeout: 60000 }, async () => {
  await withAsk(async () => {
    const page = await open('link-blank.html');
    await clickCenter(page, '#go');
    let n = await waitNotice(page);
    await clickNotice(page, n, 'dismiss');
    await sleep(400);
    await clickCenter(page, '#go');
    n = await waitNotice(page);
    assert.ok(n, 'asked again after closing');
    const newTab = h.context.waitForEvent('page', { timeout: 5000 });
    await clickNotice(page, n, 'always');
    await (await newTab).close();
    await page.close();
    const muted = await h.storage(async () => (await chrome.storage.local.get('noticeMuted')).noticeMuted);
    assert.ok(!muted || !muted.localhost, 'site must not be muted in ask mode');

    const r = await h.run('link-blank.html', (p) => clickCenter(p, '#go'));
    assert.equal(r.alive, 1, 'allowed destination opens directly');
    await expectNoNotice(r.page, 200);
    await r.page.close();
  });
});