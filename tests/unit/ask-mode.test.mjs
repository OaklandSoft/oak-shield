// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../extension/shared/site.js';
import '../../extension/shared/policy.js';

const { policy } = globalThis.__oakShared;
const NOW = 1_000_000;
const SRC = 'https://manhwa.example/read/7';
const LINK = 'https://mirror.other/chapter/8';

const click = (over = {}) => ({ kind: 'click', t: NOW - 100, href: '', hrefAtClick: '', interactive: true, overlay: false, button: 0, mod: false, ...over });
const ask = (targetUrl, c) => policy.decidePopup({ mode: 'ask', sourceUrl: SRC, targetUrl, click: c, now: NOW });

test('ask: a plain click on a link that opens a new tab is held', () => {
  assert.deepEqual(ask(LINK, click({ href: LINK, hrefAtClick: LINK })), { verdict: 'block', reason: 'ask-popup' });
});

test('ask: explicit new-tab gestures on that link pass (middle-click, Ctrl/Shift+click, context menu)', () => {
  assert.equal(ask(LINK, click({ href: LINK, hrefAtClick: LINK, mod: true })).verdict, 'allow');
  assert.equal(ask(LINK, click({ kind: 'auxclick', button: 1, href: LINK, hrefAtClick: LINK })).verdict, 'allow');
  assert.equal(ask(LINK, click({ kind: 'contextmenu', href: LINK, hrefAtClick: LINK })).verdict, 'allow');
  // ...but not when the gesture was on something else
  assert.equal(ask(LINK, click({ mod: true })).verdict, 'block');
});

test('ask: the browser\'s own "Search the web for…" on the selected text passes', () => {
  const ctx = click({ kind: 'contextmenu', interactive: false, selection: 'oak shield' });
  assert.equal(ask('https://www.bing.com/search?q=oak+shield', ctx).reason, 'context-search');
  assert.equal(ask('https://www.bing.com/search?q=other', ctx).verdict, 'block');
});

test('ask: same-site popups from a button are held too', () => {
  assert.deepEqual(ask('https://manhwa.example/player', click()), { verdict: 'block', reason: 'ask-popup' });
});

test('ask: sign-in / payment popups still open (they talk back to the page)', () => {
  assert.equal(ask('https://accounts.google.com/o/oauth2/auth', click()).verdict, 'allow');
});

test('ask: tricks keep their own (silent) reasons', () => {
  assert.equal(ask(LINK, null).reason, 'no-user-gesture');
  assert.equal(ask(LINK, click({ overlay: true })).reason, 'invisible-overlay');
  assert.equal(policy.decideBlankPopup({ mode: 'ask', click: click(), now: NOW }).reason, 'blank-popup');
});

test('ask: same-tab redirects follow Strict rules', () => {
  const d = policy.decideNavigation({ mode: 'ask', sourceUrl: SRC, targetUrl: LINK, click: click(), now: NOW, userInitiated: false });
  assert.deepEqual(d, { verdict: 'block', reason: 'script-redirect' });
});

test('ask: the question is shown for real clicks only', () => {
  assert.equal(policy.isAskWorthy('ask-popup', click(), NOW), true);
  assert.equal(policy.isAskWorthy('ask-popup', click({ interactive: false }), NOW), false);
});
