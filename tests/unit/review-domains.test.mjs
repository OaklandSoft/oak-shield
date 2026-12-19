// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  splitDomains, applyReview, commitMessage, reachOf, reachReport,
} from '../../scripts/review-domains.mjs';

const base = () => ({ about: 'x', block: ['b.com', 'd.com'], reported: ['r.net'], allow: ['m.org', 'z.net'] });

test('review: domains are split on spaces, commas and new lines', () => {
  assert.deepEqual(splitDomains(' a.com, b.com\nc.com;d.com  '), ['a.com', 'b.com', 'c.com', 'd.com']);
  assert.deepEqual(splitDomains(''), []);
});

test('review: names from reports, written with [.] or pasted as addresses, become plain domains', () => {
  assert.deepEqual(splitDomains('estafa[.]example[.]com hxxps://bad-site[.]com/login?a=1 https://x.org/p#h'),
    ['estafa.example.com', 'bad-site.com', 'x.org']);
  assert.deepEqual(splitDomains('hxxp[:]//a(.)net'), ['a.net']);
  // Anything else stays as typed, so applyReview still rejects it.
  assert.throws(() => applyReview(base(), 'reported', splitDomains('ftp://a.com')));
});

test('review: block adds in order, moves from the other lists and keeps other fields', () => {
  const res = applyReview(base(), 'block', ['WWW.A.com', 'z.net', 'd.com', 'c.com', 'c.com', 'r.net']);
  assert.deepEqual(res.review.block, ['a.com', 'b.com', 'c.com', 'd.com', 'r.net', 'z.net']);
  assert.deepEqual(res.review.allow, ['m.org']);
  assert.deepEqual(res.review.reported, []);
  assert.equal(res.review.about, 'x');
  assert.deepEqual(res.added, ['a.com', 'c.com']);
  assert.deepEqual(res.moved, ['z.net', 'r.net']);
  assert.deepEqual(res.already, ['d.com']);
  assert.equal(commitMessage('block', res),
    'Block 4 reviewed popular domains\n\na.com\nc.com\nr.net\nz.net\n\nMoved from another list of the review: r.net, z.net\n');
});

test('review: reported domains go to their own list and name the issue', () => {
  const res = applyReview(base(), 'reported', ['estafa-ejemplo.com', 'tienda.sitio-grande.com', 'b.com']);
  assert.deepEqual(res.review.reported, ['estafa-ejemplo.com', 'r.net', 'tienda.sitio-grande.com', 'b.com'].sort());
  assert.deepEqual(res.review.block, ['d.com']);
  assert.equal(commitMessage('reported', applyReview(base(), 'reported', ['estafa-ejemplo.com']), '12'),
    'Block 1 reported domain\n\nestafa-ejemplo.com\n\nReported in #12\n');
});

test('review: allow takes a domain out of block and reported', () => {
  const res = applyReview(base(), 'allow', ['b.com', 'r.net']);
  assert.deepEqual(res.review.block, ['d.com']);
  assert.deepEqual(res.review.reported, []);
  assert.deepEqual(res.review.allow, ['b.com', 'm.org', 'r.net', 'z.net']);
  assert.equal(commitMessage('allow', res), 'Allow 2 reviewed domains\n\nb.com\nr.net\n\nMoved from another list of the review: b.com, r.net\n');
});

test('review: a file without the reported list still works', () => {
  const res = applyReview({ block: [], allow: [] }, 'reported', ['estafa.net']);
  assert.deepEqual(res.review, { block: [], allow: [], reported: ['estafa.net'] });
});

test('review: nothing changes when a domain is not valid or nothing is new', () => {
  const review = base();
  assert.throws(() => applyReview(review, 'block', ['ok.com', 'not a domain', '#99689']), /Not valid domains: not a domain, #99689/);
  assert.throws(() => applyReview(review, 'reported', []), /No domains/);
  assert.throws(() => applyReview(review, 'maybe', ['ok.com']), /Unknown decision/);
  assert.deepEqual(review, base());
  const same = applyReview(review, 'block', ['b.com']);
  assert.equal(commitMessage('block', same), '');
});

test('review: essential sites and shared hosting services are never blocked', () => {
  const review = base();
  for (const d of ['google.com', 'mail.google.com', 'github.io', 'blogspot.com', 'paypal.com']) {
    for (const decision of ['block', 'reported']) {
      assert.throws(() => applyReview(review, decision, ['ok.com', d]), /never blocks/, `${decision} ${d}`);
    }
  }
  assert.deepEqual(review, base());
  // A customer's page on a hosting service is blocked on its own; allowing an essential site is harmless.
  assert.deepEqual(applyReview(review, 'reported', ['estafa.github.io']).added, ['estafa.github.io']);
  assert.deepEqual(applyReview(review, 'allow', ['google.com']).added, ['google.com']);
});

test('review: what blocking a reported domain reaches', () => {
  const ranking = new Map([['sitio-grande.com', 1234], ['popular.org', 50]]);
  const reach = reachOf(['estafa-ejemplo.com', 'tienda.sitio-grande.com', 'popular.org', 'a.b.sitio-grande.com', 'estafa.github.io'], ranking);
  assert.deepEqual(reach.popular, [{ domain: 'popular.org', rank: 50 }]);
  assert.deepEqual(reach.partOf, [
    { domain: 'tienda.sitio-grande.com', parent: 'sitio-grande.com', rank: 1234 },
    { domain: 'a.b.sitio-grande.com', parent: 'sitio-grande.com', rank: 1234 },
  ]);
  assert.deepEqual(reach.hosted, [{ domain: 'estafa.github.io', parent: 'github.io' }]);
  const lines = reachReport(reach);
  assert.match(lines[0], /popular\.org is a popular site \(#50/);
  assert.match(lines[1], /only this subdomain is blocked; sitio-grande\.com \(#1234\) stays open/);
  assert.match(lines[3], /only this page is blocked; the other customers of github\.io stay open/);
  assert.deepEqual(reachOf(['estafa-ejemplo.com'], ranking), { popular: [], partOf: [], hosted: [] });
});
