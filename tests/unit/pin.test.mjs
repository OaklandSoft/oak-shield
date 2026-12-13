// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashSecret, verifySecret, lockDuration, isValidPin, newRecoveryCode, normalizeRecovery, PIN_ITERATIONS, MAX_LOCK_MS } from '../../extension/background/pin-core.js';

test('pin: PBKDF2 hash verifies the right PIN only, with a random salt', async () => {
  const r = await hashSecret('2468', 1000);
  assert.equal(await verifySecret('2468', r), true);
  assert.equal(await verifySecret('2469', r), false);
  assert.equal(await verifySecret('', r), false);
  const r2 = await hashSecret('2468', 1000);
  assert.notEqual(r.salt, r2.salt);
  assert.notEqual(r.hash, r2.hash);
  assert.equal(await verifySecret('2468', { ...r, iterations: 0 }), false);
  assert.equal(await verifySecret('2468', null), false);
  assert.ok(PIN_ITERATIONS >= 600000);
});

test('pin: default iteration count works with WebCrypto', async () => {
  const r = await hashSecret('correct horse');
  assert.equal(r.iterations, PIN_ITERATIONS);
  assert.equal(await verifySecret('correct horse', r), true);
});

test('pin: lockout grows after 5 failures and is capped', () => {
  for (let i = 0; i < 5; i++) assert.equal(lockDuration(i), 0);
  assert.equal(lockDuration(5), 30000);
  assert.equal(lockDuration(6), 60000);
  assert.equal(lockDuration(7), 120000);
  assert.equal(lockDuration(50), MAX_LOCK_MS);
});

test('pin: valid PINs and recovery codes', () => {
  for (const ok of ['1234', 'abcd', 'a long pass phrase']) assert.ok(isValidPin(ok), ok);
  for (const bad of ['', '123', 'x'.repeat(65), 1234, null, 'ab\ncd']) assert.ok(!isValidPin(bad), String(bad));
  const code = newRecoveryCode();
  assert.match(code, /^[A-HJ-NP-Z2-9]{5}(-[A-HJ-NP-Z2-9]{5}){3}$/);
  assert.notEqual(code, newRecoveryCode());
  assert.equal(normalizeRecovery(' abcde-fghjk lmnpq_rstuv '), 'ABCDEFGHJKLMNPQRSTUV');
});
