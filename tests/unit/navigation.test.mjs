// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../extension/shared/site.js';
import '../../extension/shared/policy.js';

const { policy } = globalThis.__oakShared;
const NOW = 1_000_000;
const SRC = 'https://manhwa.example/read/7';

const click = (over = {}) => ({ kind: 'click', t: NOW - 100, href: '', hrefAtClick: '', interactive: true, overlay: false, ...over });
const nav = (targetUrl, c, over = {}) =>
  policy.decideNavigation({ mode: 'smart', sourceUrl: SRC, targetUrl, click: c, now: NOW, userInitiated: false, ...over });

test('navigation: off mode, non-web and same-site targets are allowed', () => {
  assert.equal(nav('https://ads.bad/', click({ interactive: false }), { mode: 'off' }).verdict, 'allow');
  assert.equal(nav('javascript:void(0)', click()).reason, 'not-web');
  assert.equal(nav('https://cdn.manhwa.example/ch/8', click({ interactive: false })).reason, 'same-site');
});

test('navigation: automatic redirects without a click are out of scope', () => {
  assert.deepEqual(nav('https://other.site/', null), { verdict: 'allow', reason: 'no-click' });
  assert.equal(nav('https://other.site/', click({ t: NOW - 5000 })).reason, 'no-click');
  assert.equal(nav('https://other.site/', click({ kind: 'contextmenu' })).reason, 'no-click');
});

test('navigation: a click on page background that redirects is a hijack', () => {
  assert.deepEqual(nav('https://ads.bad/land', click({ interactive: false })), { verdict: 'block', reason: 'click-hijack' });
});

test('navigation: invisible overlay and tab-under are blocked', () => {
  assert.equal(nav('https://ads.bad/', click({ overlay: true })).reason, 'invisible-overlay');
  assert.equal(nav('https://ads.bad/', click(), { lastPopupAt: NOW - 500 }).reason, 'tab-under');
  assert.equal(nav('https://ads.bad/', click(), { lastPopupAt: NOW - 5000 }).verdict, 'allow');
});

test('navigation: the link the user clicked is followed even when a script performs it', () => {
  const href = 'https://other.site/page';
  assert.equal(nav(href, click({ href, hrefAtClick: href, interactive: true })).reason, 'clicked-link');
  assert.equal(nav(href, click({ href: '', hrefAtClick: href })).reason, 'clicked-link');
});

test('navigation: interactive button redirect is allowed in smart, blocked in strict, trusted always allowed', () => {
  assert.deepEqual(nav('https://other.site/', click()), { verdict: 'allow', reason: 'interactive-click' });
  assert.deepEqual(nav('https://other.site/', click(), { mode: 'strict' }), { verdict: 'block', reason: 'script-redirect' });
  assert.equal(nav('https://accounts.google.com/o/oauth2', click(), { mode: 'strict' }).verdict, 'allow');
});

test('navigation: user-initiated link follows only catch swapped links and overlays', () => {
  const ui = { userInitiated: true };
  assert.equal(nav('https://other.site/', null, ui).reason, 'user-navigation');
  assert.equal(nav('https://other.site/', click({ interactive: false }), ui).verdict, 'allow');
  const swapped = click({ href: 'https://manhwa.example/next', hrefAtClick: 'https://ads.bad/x' });
  assert.deepEqual(nav('https://ads.bad/x', swapped, ui), { verdict: 'block', reason: 'swapped-link' });
  assert.equal(nav('https://ads.bad/', click({ overlay: true }), ui).reason, 'invisible-overlay');
});

test('isAskWorthy: only for real interactive clicks on askable reasons', () => {
  assert.equal(policy.isAskWorthy('cross-site-popup', click(), NOW), true);
  assert.equal(policy.isAskWorthy('script-redirect', click(), NOW), true);
  assert.equal(policy.isAskWorthy('no-user-gesture', click(), NOW), false);
  assert.equal(policy.isAskWorthy('invisible-overlay', click(), NOW), false);
  assert.equal(policy.isAskWorthy('cross-site-popup', click({ interactive: false }), NOW), false);
  assert.equal(policy.isAskWorthy('cross-site-popup', click({ overlay: true }), NOW), false);
  assert.equal(policy.isAskWorthy('cross-site-popup', click({ kind: 'contextmenu' }), NOW), false);
  assert.equal(policy.isAskWorthy('cross-site-popup', null, NOW), false);
  assert.equal(policy.isAskWorthy('cross-site-popup', click({ t: NOW - 5000 }), NOW), false);
});
