// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: the optional PIN (phase 7) — setting it, the prompt in extension pages, what it
// protects, lockout and the recovery code.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { launch, clickCenter, waitFor, waitNotice } from './harness.mjs';

let h;
let optionsUrl;
before(async () => {
  h = await launch();
  optionsUrl = new URL('/options/options.html', h.sw.url()).href;
});
after(async () => { await h?.close(); });
beforeEach(async () => {
  await h.storage(() => chrome.storage.local.clear());
  await h.storage(() => chrome.storage.session.remove('oakPinUnlocked'));
});

async function openOptions() {
  const page = await h.context.newPage();
  await page.goto(optionsUrl + '#pin');
  await page.waitForSelector('#pin-state');
  return page;
}
const msg = (page, m) => page.evaluate((m) => chrome.runtime.sendMessage(m), m);

async function setPinFromOptions(page, pin) {
  await page.fill('#pin-new-1', pin);
  await page.fill('#pin-new-2', pin);
  await page.click('#pin-new button');
  await page.locator('#pin-recovery').waitFor({ state: 'visible' });
  return page.locator('#pin-recovery-code').textContent();
}

test('pin: set it, get a recovery code once; stored only as a PBKDF2 hash', { timeout: 60000 }, async () => {
  const page = await openOptions();
  assert.match(await page.locator('#pin-state').textContent(), /No PIN/);
  // Mismatch is refused in the page.
  await page.fill('#pin-new-1', '2468');
  await page.fill('#pin-new-2', '2469');
  await page.click('#pin-new button');
  await page.locator('#error').waitFor({ state: 'visible' });
  const code = await setPinFromOptions(page, '2468');
  assert.match(code, /^[A-Z2-9]{5}(-[A-Z2-9]{5}){3}$/);
  await waitFor(async () => /unlocked for \d+ min/.test(await page.locator('#pin-state').textContent()));
  const stored = (await h.storage(() => chrome.storage.local.get('pin'))).pin;
  assert.equal(stored.pin.iterations, 600000);
  assert.ok(!JSON.stringify(stored).includes('2468') && !JSON.stringify(stored).includes(code.replaceAll('-', '')));
  // Not part of a settings backup.
  const { backup } = await msg(page, { type: 'oak:exportSettings' });
  assert.ok(!('pin' in backup.settings) && !('pinLock' in backup.settings));
  await page.click('#pin-recovery-done');
  assert.equal(await page.locator('#pin-recovery').isVisible(), false);
  await page.close();
});

test('pin: locked settings ask for the PIN in the page, and the background refuses without it', { timeout: 60000 }, async () => {
  const page = await openOptions();
  await setPinFromOptions(page, '2468');
  await page.click('#pin-lock');
  await waitFor(async () => /locked/.test(await page.locator('#pin-state').textContent()));

  // Straight messages are refused while locked.
  for (const m of [{ type: 'oak:setToggle', key: 'phishing', value: false }, { type: 'oak:resetSettings' },
    { type: 'oak:setMode', site: 'example.com', mode: 'off' }, { type: 'oak:removePin' }, { type: 'oak:setPin', pin: '0000' }]) {
    assert.deepEqual(await msg(page, m), { error: 'locked' }, m.type);
  }

  // A change from the page shows the prompt: wrong PIN, then the right one, then it applies.
  await page.click('#nav a[href="#general"]');
  await page.selectOption('#default-mode', 'strict');
  const dlg = page.locator('dialog.oak-pin');
  await dlg.waitFor({ state: 'visible' });
  await dlg.locator('input').fill('1111');
  await dlg.locator('button[type=submit]').click();
  await dlg.locator('.oak-pin-error').waitFor({ state: 'visible' });
  assert.match(await dlg.locator('.oak-pin-error').textContent(), /Wrong PIN/);
  await dlg.locator('input').fill('2468');
  await dlg.locator('button[type=submit]').click();
  await waitFor(async () => (await h.storage(() => chrome.storage.local.get('defaultMode'))).defaultMode === 'strict');

  // Cancelling the prompt changes nothing and shows no error.
  await msg(page, { type: 'oak:lock' });
  await page.selectOption('#default-mode', 'ask');
  await dlg.waitFor({ state: 'visible' });
  await dlg.locator('button[value=cancel]').click();
  await page.waitForTimeout(300);
  assert.equal((await h.storage(() => chrome.storage.local.get('defaultMode'))).defaultMode, 'strict');
  assert.equal(await page.locator('#error').isVisible(), false);
  await page.close();
});

test('pin: 5 wrong attempts lock it for a while, even for the right PIN', { timeout: 60000 }, async () => {
  const page = await openOptions();
  await setPinFromOptions(page, '2468');
  for (let i = 0; i < 4; i++) assert.deepEqual(await msg(page, { type: 'oak:unlock', pin: 'nope' + i }), { error: 'wrong pin' });
  assert.deepEqual(await msg(page, { type: 'oak:unlock', pin: 'nope' }), { error: 'too many attempts' });
  assert.deepEqual(await msg(page, { type: 'oak:unlock', pin: '2468' }), { error: 'too many attempts' });
  const st = await msg(page, { type: 'oak:pinStatus' });
  assert.ok(st.retryAt > Date.now() + 20000 && st.retryAt <= Date.now() + 31000, String(st.retryAt - Date.now()));
  // Recovery codes count as attempts too.
  assert.deepEqual(await msg(page, { type: 'oak:recoverPin', code: 'AAAAA-AAAAA-AAAAA-AAAAA' }), { error: 'too many attempts' });
  // Once the wait is over, the right PIN works and resets the count.
  await h.storage(() => chrome.storage.local.get('pinLock').then(({ pinLock }) => chrome.storage.local.set({ pinLock: { ...pinLock, until: 0 } })));
  assert.deepEqual(await msg(page, { type: 'oak:unlock', pin: '2468' }), { ok: true });
  assert.equal((await h.storage(() => chrome.storage.local.get('pinLock'))).pinLock, undefined);
  await page.close();
});

test('pin: the recovery code removes a forgotten PIN', { timeout: 60000 }, async () => {
  const page = await openOptions();
  const code = await setPinFromOptions(page, '2468');
  await page.click('#pin-recovery-done');
  await msg(page, { type: 'oak:lock' });
  await page.fill('#pin-recover-input', 'WRONG-CODE0-00000-00000');
  await page.click('#pin-recover button');
  await waitFor(async () => /not right/.test(await page.locator('#error').textContent()));
  await page.fill('#pin-recover-input', code.toLowerCase().replaceAll('-', ' '));
  await page.click('#pin-recover button');
  await waitFor(async () => /No PIN/.test(await page.locator('#pin-state').textContent()));
  assert.equal((await h.storage(() => chrome.storage.local.get('pin'))).pin, undefined);
  await page.close();
});

test('pin: notices offer no "Always allow", and the popup asks before changing a mode', { timeout: 60000 }, async () => {
  const opt = await openOptions();
  await setPinFromOptions(opt, '2468');
  await msg(opt, { type: 'oak:lock' });

  const r = await h.run('popup-button.html', (p) => clickCenter(p, '#go'), { wait: 300 });
  assert.equal(r.alive, 0);
  const n = await waitNotice(r.page);
  assert.deepEqual(Object.keys(n.buttons).sort(), ['dismiss', 'once']);
  await n.cdp.detach();
  const popup = await h.context.newPage();
  await popup.goto(new URL('/popup/popup.html', h.sw.url()).href);
  await r.page.bringToFront();
  await popup.reload();
  await popup.locator('#modes button[data-mode="off"]').click();
  const dlg = popup.locator('dialog.oak-pin');
  await dlg.waitFor({ state: 'visible' });
  await dlg.locator('input').fill('2468');
  await dlg.locator('button[type=submit]').click();
  await waitFor(async () => (await h.storage(() => chrome.storage.local.get('siteModes'))).siteModes?.localhost === 'off');
  assert.equal(await popup.locator('#error').isVisible(), false);
  await popup.close();
  await r.page.close();
  await opt.close();
});
