// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../extension/shared/site.js';
import '../../extension/shared/policy.js';

const { site, policy } = globalThis.__oakShared;
const NOW = 1_000_000;
const SRC = 'https://movies.example/watch/1';

const click = (over = {}) => ({ kind: 'click', t: NOW - 100, href: '', hrefAtClick: '', interactive: true, overlay: false, ...over });
const decide = (targetUrl, c, mode = 'smart', sourceUrl = SRC) =>
  policy.decidePopup({ mode, sourceUrl, targetUrl, click: c, now: NOW });

test('site: registrable domains', () => {
  assert.equal(site.siteOf('https://a.b.example.com/x'), 'example.com');
  assert.equal(site.siteOf('https://shop.example.co.uk/'), 'example.co.uk');
  assert.equal(site.siteOf('https://www.tienda.com.mx/'), 'tienda.com.mx');
  assert.equal(site.siteOf('https://alice.github.io/'), 'alice.github.io');
  assert.equal(site.siteOf('https://x.blob.core.windows.net/'), 'x.blob.core.windows.net');
  assert.equal(site.siteOf('http://127.0.0.1:8080/'), '127.0.0.1');
  assert.equal(site.siteOf('http://localhost:3000/'), 'localhost');
  assert.equal(site.siteOf('blob:https://cdn.example.com/uuid'), 'example.com');
  assert.equal(site.siteOf('not a url'), '');
  assert.ok(site.sameSite('https://a.example.com', 'https://b.example.com/x'));
  assert.ok(!site.sameSite('https://alice.github.io', 'https://bob.github.io'));
  assert.ok(!site.sameSite('', ''));
});

test('off mode allows everything', () => {
  assert.equal(decide('https://ads.bad/', null, 'off').verdict, 'allow');
});

test('blocks popup without a recent click', () => {
  assert.deepEqual(decide('https://ads.bad/', null), { verdict: 'block', reason: 'no-user-gesture' });
  assert.equal(decide('https://ads.bad/', click({ t: NOW - 5000 })).reason, 'no-user-gesture');
});

test('blocks cross-site popup from a click on something else (document-level ad listener)', () => {
  assert.deepEqual(decide('https://ads.bad/landing', click()), { verdict: 'block', reason: 'cross-site-popup' });
});

test('allows the link the user clicked, even cross-site', () => {
  const c = click({ href: 'https://news.other/story#top', hrefAtClick: 'https://news.other/story#top' });
  assert.deepEqual(decide('https://news.other/story', c), { verdict: 'allow', reason: 'clicked-link' });
});

test('blocks a link whose href was swapped to another site after pointerdown', () => {
  const c = click({ href: 'https://movies.example/ep2', hrefAtClick: 'https://ads.bad/x' });
  assert.equal(decide('https://ads.bad/x', c).reason, 'swapped-link');
});

test('blocks clicks on invisible overlays, even when the overlay is a link', () => {
  const c = click({ overlay: true, interactive: false, href: 'https://ads.bad/', hrefAtClick: 'https://ads.bad/' });
  assert.equal(decide('https://ads.bad/', c).reason, 'invisible-overlay');
});

test('same-site popups: allowed in smart, need an interactive target in strict', () => {
  assert.equal(decide('https://cdn.movies.example/player', click({ interactive: false })).verdict, 'allow');
  assert.equal(decide('https://movies.example/p', click({ interactive: false }), 'strict').reason, 'strict-same-site');
  assert.equal(decide('https://movies.example/p', click({ interactive: true }), 'strict').verdict, 'allow');
});

test('trusted login/share destinations are allowed after a real click', () => {
  assert.equal(decide('https://accounts.google.com/o/oauth2/auth?x=1', click()).reason, 'trusted-destination');
  assert.equal(decide('https://twitter.com/intent/tweet?text=hi', click()).reason, 'trusted-destination');
  // exact host only: look-alike or user-controlled subdomains are not trusted
  assert.equal(decide('https://accounts.google.com.evil.io/', click()).verdict, 'block');
  assert.equal(decide('https://evil.paypal.com.attacker.net/', click()).verdict, 'block');
  // http is never trusted
  assert.equal(decide('http://accounts.google.com/', click()).verdict, 'block');
});

test('dangerous schemes are blocked; same-site blob allowed', () => {
  assert.equal(decide('javascript:alert(1)', click()).reason, 'unsafe-scheme');
  assert.equal(decide('data:text/html,hi', click()).reason, 'unsafe-scheme');
  assert.equal(decide('blob:https://movies.example/123', click()).verdict, 'allow');
  assert.equal(decide('blob:https://ads.bad/123', click()).reason, 'unsafe-scheme');
});

test('context menu "open in new tab" only for the right-clicked link', () => {
  const ctx = { ...click({ href: 'https://other.site/a', hrefAtClick: 'https://other.site/a' }), kind: 'contextmenu', t: NOW - 20000 };
  assert.equal(decide('https://other.site/a', ctx).verdict, 'allow');
  assert.equal(decide('https://movies.example/b', ctx).reason, 'context-menu-mismatch');
});

test('context menu "Search the web for…": only a known engine searching the selected text', () => {
  const ctx = (over = {}) => ({ ...click(), kind: 'contextmenu', t: NOW - 3000, interactive: false, selection: 'oak  shield\nblocker ', ...over });
  const ok = (url, c = ctx()) => decide(url, c).verdict === 'allow' && decide(url, c).reason === 'context-search';
  // Edge (Bing), Chrome (Google), Brave Search and others; spaces and case do not matter.
  assert.ok(ok('https://www.bing.com/search?q=oak+shield+blocker&form=WSBEDG'));
  assert.ok(ok('https://www.google.com/search?q=Oak%20Shield%20Blocker&oq=x'));
  assert.ok(ok('https://www.google.co.uk/search?q=oak+shield+blocker'));
  assert.ok(ok('https://search.brave.com/search?q=oak+shield+blocker'));
  assert.ok(ok('https://duckduckgo.com/?q=oak+shield+blocker'));
  assert.ok(ok('https://es.search.yahoo.com/search?p=oak+shield+blocker'));
  assert.ok(ok('https://www.ecosia.org/search?q=oak+shield+blocker'));
  // Something else than the selection, or nothing selected.
  assert.equal(decide('https://www.bing.com/search?q=casino', ctx()).reason, 'context-menu-mismatch');
  assert.equal(decide('https://www.bing.com/search?q=oak+shield+blocker', ctx({ selection: '' })).reason, 'context-menu-mismatch');
  assert.equal(decide('https://www.bing.com/search?q=oak+shield+blocker+free', ctx()).reason, 'context-menu-mismatch');
  // Not a search engine, a look-alike host, another path, http or an old right-click.
  assert.equal(decide('https://ads.bad/search?q=oak+shield+blocker', ctx()).reason, 'context-menu-mismatch');
  assert.equal(decide('https://bing.com.ads.bad/search?q=oak+shield+blocker', ctx()).reason, 'context-menu-mismatch');
  assert.equal(decide('https://www.bing.com/ck/a?q=oak+shield+blocker', ctx()).reason, 'context-menu-mismatch');
  assert.equal(decide('http://www.bing.com/search?q=oak+shield+blocker', ctx()).verdict, 'block');
  assert.equal(decide('https://www.bing.com/search?q=oak+shield+blocker', ctx({ t: NOW - 70000 })).reason, 'no-user-gesture');
  // A plain click never counts, even with a selection.
  assert.equal(decide('https://www.bing.com/search?q=oak+shield+blocker', { ...ctx(), kind: 'click' }).verdict, 'block');
  // A very long selection the browser cut short still matches.
  const long = 'word '.repeat(300).trim();
  assert.ok(ok('https://www.bing.com/search?q=' + encodeURIComponent(long.slice(0, 400)), ctx({ selection: long })));
  assert.equal(decide('https://www.bing.com/search?q=word', ctx({ selection: long })).reason, 'context-menu-mismatch');
});

test('context menu "Search image with…": only on an image, only image-search pages', () => {
  const img = { ...click(), kind: 'contextmenu', t: NOW - 3000, interactive: false, selection: '', image: true };
  assert.equal(decide('https://lens.google.com/uploadbyurl?url=https%3A%2F%2Fmovies.example%2Fa.jpg', img).reason, 'context-search');
  assert.equal(decide('https://www.bing.com/images/search?view=detailv2&iss=sbi&q=imgurl:https://movies.example/a.jpg', img).reason, 'context-search');
  assert.equal(decide('https://www.bing.com/search?q=x', img).reason, 'context-menu-mismatch');
  assert.equal(decide('https://lens.google.com/uploadbyurl?url=x', { ...img, image: false }).reason, 'context-menu-mismatch');
});

test('about:blank popups are deferred, then judged by the click', () => {
  assert.equal(decide('about:blank', click()).verdict, 'defer');
  const blank = (c, mode = 'smart') => policy.decideBlankPopup({ mode, click: c, now: NOW });
  assert.equal(blank(click({ interactive: true })).verdict, 'allow');
  assert.equal(blank(click({ interactive: false })).verdict, 'block');
  assert.equal(blank(click({ overlay: true })).verdict, 'block');
  assert.equal(blank(click(), 'strict').verdict, 'block');
  assert.equal(blank(null).verdict, 'block');
});

test('urlMatches ignores hash and query differences on the same path', () => {
  assert.ok(policy.urlMatches('https://a.com/x?y=1#h', 'https://a.com/x?y=2'));
  assert.ok(!policy.urlMatches('https://a.com/x', 'https://a.com/z'));
  assert.ok(!policy.urlMatches('https://a.com/x', 'https://b.com/x'));
});

test('targets: keywords are case-insensitive, frame names keep their case', () => {
  const k = (t) => policy.classifyTarget(t);
  for (const t of ['', undefined, null, '_self', '_SELF']) assert.deepEqual(k(t), { kind: 'self', name: '' }, String(t));
  for (const t of ['_top', '_Parent']) assert.equal(k(t).kind, 'up', t);
  assert.equal(k('_BLANK').kind, 'blank');
  assert.deepEqual(k('MixedCase'), { kind: 'named', name: 'MixedCase' });
  assert.deepEqual(k('_unknown'), { kind: 'named', name: '_unknown' });
  assert.deepEqual(k(42), { kind: 'named', name: '42' });
});
