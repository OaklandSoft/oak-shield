// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitDomains, applyReview, commitMessage } from '../../scripts/review-domains.mjs';

const base = () => ({ about: 'x', block: ['b.com', 'd.com'], allow: ['m.org', 'z.net'] });

test('review: domains are split on spaces, commas and new lines', () => {
  assert.deepEqual(splitDomains(' a.com, b.com\nc.com;d.com  '), ['a.com', 'b.com', 'c.com', 'd.com']);
  assert.deepEqual(splitDomains(''), []);
});

test('review: block adds in order, moves from allow and keeps other fields', () => {
  const res = applyReview(base(), 'block', ['WWW.A.com', 'z.net', 'd.com', 'c.com', 'c.com']);
  assert.deepEqual(res.review.block, ['a.com', 'b.com', 'c.com', 'd.com', 'z.net']);
  assert.deepEqual(res.review.allow, ['m.org']);
  assert.equal(res.review.about, 'x');
  assert.deepEqual(res.added, ['a.com', 'c.com']);
  assert.deepEqual(res.moved, ['z.net']);
  assert.deepEqual(res.already, ['d.com']);
  assert.equal(commitMessage('block', res), 'Block 3 reviewed popular domains\n\na.com\nc.com\nz.net\n\nMoved from allow: z.net\n');
});

test('review: allow works the same way the other way round', () => {
  const res = applyReview(base(), 'allow', ['b.com']);
  assert.deepEqual(res.review.block, ['d.com']);
  assert.deepEqual(res.review.allow, ['b.com', 'm.org', 'z.net']);
  assert.equal(commitMessage('allow', res), 'Allow 1 reviewed popular domain\n\nb.com\n\nMoved from block: b.com\n');
});

test('review: nothing changes when a domain is not valid or nothing is new', () => {
  const review = base();
  assert.throws(() => applyReview(review, 'block', ['ok.com', 'not a domain', '#99689']), /Not valid domains: not a domain, #99689/);
  assert.throws(() => applyReview(review, 'block', []), /No domains/);
  assert.throws(() => applyReview(review, 'maybe', ['ok.com']), /Unknown decision/);
  assert.deepEqual(review, base());
  const same = applyReview(review, 'block', ['b.com']);
  assert.equal(commitMessage('block', same), '');
});
