// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: the toolbar popup's "Remove overlay & unlock scroll" button.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, clickCenter, sleep } from './harness.mjs';

let h;
let extId;
before(async () => {
  h = await launch();
  extId = new URL(h.sw.url()).host;
});
after(async () => { await h?.close(); });

async function open(name) {
  const page = await h.context.newPage();
  await page.goto(`${h.lab.same}/${name}`);
  await page.waitForLoadState('load');
  await sleep(200);
  return page;
}

// Opens the toolbar popup for `page` (the popup acts on the active tab) and presses the button.
async function pressUnblock(page) {
  const popup = await h.context.newPage();
  await popup.goto(`chrome-extension://${extId}/popup/popup.html`);
  await page.bringToFront();
  await popup.reload();
  await popup.locator('#unblock').waitFor({ state: 'visible', timeout: 5000 });
  await popup.click('#unblock');
  await popup.locator('#unblock-status').waitFor({ state: 'visible', timeout: 5000 });
  const status = await popup.locator('#unblock-status').textContent();
  const error = await popup.locator('#error').isVisible();
  await popup.close();
  return { status, error };
}

const visible = (page, sel) => page.evaluate((s) => {
  const el = document.querySelector(s);
  return !!el && getComputedStyle(el).display !== 'none';
}, sel);

// With the real mouse wheel (scripts can still scroll an overflow:hidden page; the user cannot).
async function canScroll(page) {
  const before = await page.evaluate(() => scrollY);
  await page.mouse.move(400, 300);
  await page.mouse.wheel(0, 400);
  await sleep(300);
  return (await page.evaluate(() => scrollY)) > before;
}

test('unblock: removes a dark overlay plus the invisible trap above it and unlocks scrolling', { timeout: 30000 }, async () => {
  const page = await open('scroll-lock.html');
  await clickCenter(page, '#go');
  assert.equal(await canScroll(page), false, 'precondition: scrolling is locked');
  const r = await pressUnblock(page);
  assert.equal(r.error, false);
  assert.match(r.status, /Items removed: 2\. You can scroll the page again\./);
  assert.equal(await visible(page, '#ov'), false);
  assert.equal(await visible(page, '#trap'), false);
  assert.equal(await canScroll(page), true);
  await page.close();
});

test('unblock: undoes the body position:fixed lock and keeps the reading position', { timeout: 30000 }, async () => {
  const page = await open('body-fixed-lock.html');
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).position), 'fixed');
  const r = await pressUnblock(page);
  assert.match(r.status, /Items removed: 1\. You can scroll the page again\./);
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).position), 'static');
  assert.equal(await page.evaluate(() => scrollY), 300);
  assert.equal(await canScroll(page), true);
  await page.close();
});

test('unblock: closes a modal dialog', { timeout: 30000 }, async () => {
  const page = await open('modal-dialog.html');
  assert.equal(await page.evaluate(() => document.getElementById('dlg').open), true);
  const r = await pressUnblock(page);
  assert.match(r.status, /Items removed: 1\./);
  assert.equal(await page.evaluate(() => document.getElementById('dlg').open), false);
  await page.close();
});

test('unblock: re-hides a layer the page puts back within the watch window', { timeout: 30000 }, async () => {
  const page = await open('scroll-lock.html');
  await clickCenter(page, '#go');
  await pressUnblock(page);
  await page.evaluate(() => {
    const again = document.createElement('div');
    again.id = 'again';
    again.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.8);z-index:20000';
    document.body.append(again);
  });
  await sleep(300);
  assert.equal(await visible(page, '#again'), false);
  await page.close();
});

test('unblock: the same layer shown again is removed again (during the watch and on a second press)', { timeout: 60000 }, async () => {
  const page = await open('scroll-lock.html');
  await clickCenter(page, '#go');
  let r = await pressUnblock(page);
  assert.match(r.status, /Items removed: 2\./);

  // The page shows the very same overlay again within the 10 s watch: hidden again automatically.
  await clickCenter(page, '#go');
  await sleep(400);
  assert.equal(await visible(page, '#ov'), false, 'watch should re-hide the same element');
  assert.equal(await canScroll(page), true);

  // After the watch ends, the page shows it again: a second press must remove it again.
  await sleep(10500);
  await page.evaluate(() => scrollTo(0, 0)); // canScroll moved the page: bring #go back on screen
  await sleep(200);
  await clickCenter(page, '#go');
  await sleep(200);
  assert.equal(await visible(page, '#ov'), true, 'precondition: overlay is back');
  assert.equal(await canScroll(page), false, 'precondition: scrolling locked again');
  r = await pressUnblock(page);
  assert.match(r.status, /Items removed: 2\. You can scroll the page again\./);
  assert.equal(await visible(page, '#ov'), false);
  assert.equal(await canScroll(page), true);
  await page.close();
});

test('unblock: leaves an app whose whole interface is one fixed container alone', { timeout: 30000 }, async () => {
  const page = await open('app-shell.html');
  const r = await pressUnblock(page);
  assert.equal(r.status, 'Nothing to remove on this page.');
  assert.equal(await visible(page, '#app'), true);
  await page.close();
});
