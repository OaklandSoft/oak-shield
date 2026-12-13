// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
import test from 'node:test';
import assert from 'node:assert/strict';
import { candidateAddresses, classifyCandidates } from '../../extension/background/webrtc-check.js';

const host = (addr, port = 50000) => `candidate:1 1 udp 2122260223 ${addr} ${port} typ host generation 0`;

test('no candidate: protected', () => {
  assert.deepEqual(classifyCandidates([]), { status: 'protected' });
});

test('addresses disguised by the browser (mDNS): connections are visible, addresses are not', () => {
  const c = [host('9defba1d-0fd1-4245-bd18-7783d96b9304.local'), host('de4ba9f9-992f-4a21-beb8-1fffe7ed0925.local', 50001)];
  assert.deepEqual(classifyCandidates(c), { status: 'hidden', count: 2 });
});

test('real addresses: exposed, each listed once', () => {
  const c = [host('192.0.2.10'), host('192.0.2.10', 50002), host('2001:db8::5'), host('abc.local')];
  assert.deepEqual(classifyCandidates(c), { status: 'exposed', addresses: ['192.0.2.10', '2001:db8::5'] });
});

test('malformed candidate strings are ignored', () => {
  assert.deepEqual(candidateAddresses(['', 'garbage', 'candidate:1 1 udp 1 192.0.2.10 1 nottyp host']), []);
});
