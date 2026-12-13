// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// Daily list updates: the list format shared by the publisher and the extension, patches, the
// release plan and the index signature (checked with WebCrypto, as the extension does).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { generateKeyPairSync } from 'node:crypto';
import {
  serializeList, parseList, diffLists, serializePatch, applyPatch, buildListRules, patchChain, CHUNK,
} from '../../extension/background/list-format.js';
import {
  planRelease, filesToKeep, gateReason, signIndex, verifyIndex, publicKeyBase64, sha256, PATCH_DAYS,
} from '../../scripts/publish-lists.mjs';
import { normalizeDomain } from '../../scripts/build-lists.mjs';

const mapOf = (pairs) => new Map(pairs);
const ORDER = ['phishing-database', 'phishdestroy'];

test('list format: canonical text is sorted, grouped by source and round-trips', () => {
  const map = mapOf([['b.com', 'phishdestroy'], ['z.net', 'phishing-database'], ['a.com', 'phishing-database'], ['c.org', 'other-src']]);
  const text = serializeList(map, ORDER);
  assert.equal(text, '@phishing-database\na.com\nz.net\n@phishdestroy\nb.com\n@other-src\nc.org\n');
  const back = parseList(text);
  assert.deepEqual([...back.map].sort(), [...map].sort());
  assert.deepEqual(back.order, [...ORDER, 'other-src']);
  assert.equal(serializeList(back.map, back.order), text, 'same text, same hash');
  for (const bad of ['a.com\n', '@phishdestroy\nnot a domain\n', '@x\na.com\na.com\n', '@Bad_Src\na.com\n']) {
    assert.throws(() => parseList(bad), bad);
  }
});

test('list format: a patch turns the old list into the new one, and refuses a list it does not fit', () => {
  const prev = mapOf([['a.com', 'phishdestroy'], ['b.com', 'phishdestroy'], ['moved.com', 'phishdestroy']]);
  const next = mapOf([['a.com', 'phishdestroy'], ['moved.com', 'phishing-database'], ['new.com', 'phishing-database']]);
  const d = diffLists(prev, next);
  assert.deepEqual(d.removed, [['b.com', 'phishdestroy'], ['moved.com', 'phishdestroy']]);
  assert.deepEqual(d.added, [['moved.com', 'phishing-database'], ['new.com', 'phishing-database']]);
  const patch = serializePatch(d);
  assert.equal(patch, '-phishdestroy b.com\n-phishdestroy moved.com\n+phishing-database moved.com\n+phishing-database new.com\n');
  const map = new Map(prev);
  assert.deepEqual(applyPatch(map, patch), { added: 2, removed: 2 });
  assert.equal(serializeList(map, ORDER), serializeList(next, ORDER));
  assert.throws(() => applyPatch(new Map(next), patch), /does not fit/);
  assert.throws(() => applyPatch(new Map(), 'garbage\n'), /bad patch/);
});

test('list format: rules per source, never-blocked domains skipped, ids from the base', () => {
  const pairs = Array.from({ length: CHUNK + 5 }, (_, i) => [`d${i}.example`, 'phishing-database']);
  pairs.push(['evil.example', 'phishdestroy'], ['google.com', 'phishdestroy'], ['mail.google.com', 'phishdestroy'], ['github.io', 'phishdestroy'], ['x.github.io', 'phishdestroy']);
  const rules = buildListRules(mapOf(pairs), ORDER, 'malware', 1000);
  assert.deepEqual(rules.map((r) => r.id), [1000, 1001, 1002]);
  assert.equal(rules[0].action.redirect.extensionPath, '/blocked/blocked.html?list=malware&src=phishing-database');
  assert.equal(rules[1].condition.requestDomains.length, 5);
  assert.equal(rules[2].action.redirect.extensionPath, '/blocked/blocked.html?list=malware&src=phishdestroy');
  assert.deepEqual(rules[2].condition.requestDomains, ['evil.example', 'x.github.io']);
  assert.equal(rules[0].priority, 2);
});

test('list format: the patch chain from a stored version', () => {
  const entry = { version: 30, patches: [{ from: 10, to: 20 }, { from: 20, to: 30 }, { from: 5, to: 10 }] };
  assert.deepEqual(patchChain(entry, 10).map((p) => p.to), [20, 30]);
  assert.deepEqual(patchChain(entry, 5).map((p) => p.to), [10, 20, 30]);
  assert.deepEqual(patchChain(entry, 30), []);
  assert.equal(patchChain(entry, 7), null);
  assert.equal(patchChain({ version: 30, patches: [] }, 20), null);
});

test('list builder: hosts lines that lost their space are repaired, real names kept', () => {
  assert.equal(normalizeDomain('0.0.0.0forum.cryptonight.net'), 'forum.cryptonight.net');
  assert.equal(normalizeDomain('0.0.0assets.cryptonight.net'), 'assets.cryptonight.net');
  assert.equal(normalizeDomain('127.0.0.1evil.com'), 'evil.com');
  assert.equal(normalizeDomain('159.253.214.149.srvlist.ukfast.net'), '159.253.214.149.srvlist.ukfast.net');
  assert.equal(normalizeDomain('0-105.com'), '0-105.com');
});

// A client that stored `map` at `entry.version` and applies the published patches.
function clientUpdate(map, fromVersion, entry, files) {
  const m = new Map(map);
  for (const p of patchChain(entry, fromVersion)) applyPatch(m, gunzipSync(files.get(p.name)).toString('utf8'));
  return sha256(serializeList(m, entry.sources)) === entry.sha256 ? m : null;
}

test('release plan: first release, a day with changes, a day without, old patches dropped', () => {
  const files = new Map();
  const day = (n) => new Date(Date.UTC(2026, 11, 1 + n, 5, 17));
  const v1 = { malware: { map: mapOf([['a.com', 'phishdestroy'], ['b.com', 'phishdestroy']]), order: ORDER }, ads: { map: mapOf([['ad.com', 'easylist-popup']]), order: ['easylist-popup'] } };
  const r1 = planRelease({ nextLists: v1, now: day(0) });
  assert.deepEqual(r1.changed, ['malware', 'ads']);
  assert.equal(r1.index.lists.malware.patches.length, 0);
  assert.ok(r1.index.serial >= Math.floor(day(0).getTime() / 60000), 'serial keeps growing even after a fresh start');
  for (const f of r1.files) files.set(f.name, f.data);
  const whole = gunzipSync(files.get(r1.index.lists.malware.file.name)).toString('utf8');
  assert.equal(sha256(whole), r1.index.lists.malware.sha256);
  assert.equal(sha256(files.get(r1.index.lists.malware.file.name)), r1.index.lists.malware.file.sha256);

  const v2 = { malware: { map: mapOf([['a.com', 'phishdestroy'], ['c.com', 'phishing-database']]), order: ORDER }, ads: v1.ads };
  const r2 = planRelease({ prevIndex: r1.index, prevMaps: { malware: v1.malware.map, ads: v1.ads.map }, nextLists: v2, now: day(1) });
  assert.deepEqual(r2.changed, ['malware']);
  assert.ok(r2.index.serial > r1.index.serial);
  assert.equal(r2.index.lists.ads.version, r1.index.lists.ads.version, 'unchanged list keeps its version');
  assert.deepEqual(r2.diffs.malware, { added: 1, removed: 1 });
  const p = r2.index.lists.malware.patches;
  assert.equal(p.length, 1);
  assert.equal(p[0].from, r1.index.lists.malware.version);
  for (const f of r2.files) files.set(f.name, f.data);
  assert.ok(clientUpdate(v1.malware.map, r1.index.lists.malware.version, r2.index.lists.malware, files));

  const same = planRelease({ prevIndex: r2.index, prevMaps: { malware: v2.malware.map, ads: v1.ads.map }, nextLists: v2, now: day(2) });
  assert.deepEqual(same.changed, [], 'nothing to publish');

  // Three releases later a client still on version 1 applies every patch in turn.
  let prev = r2;
  let prevMap = v2.malware.map;
  for (let i = 3; i <= 4; i++) {
    const next = { malware: { map: new Map([...prevMap, [`day${i}.com`, 'phishdestroy']]), order: ORDER }, ads: v1.ads };
    const r = planRelease({ prevIndex: prev.index, prevMaps: { malware: prevMap, ads: v1.ads.map }, nextLists: next, now: day(i) });
    for (const f of r.files) files.set(f.name, f.data);
    prev = r;
    prevMap = next.malware.map;
  }
  assert.equal(prev.index.lists.malware.patches.length, 3);
  const caught = clientUpdate(v1.malware.map, r1.index.lists.malware.version, prev.index.lists.malware, files);
  assert.ok(caught && caught.has('day4.com') && !caught.has('b.com'));

  // After PATCH_DAYS the old patches are gone: a client that old downloads the whole list.
  const late = { malware: { map: new Map([...prevMap, ['late.com', 'phishdestroy']]), order: ORDER }, ads: v1.ads };
  const r9 = planRelease({ prevIndex: prev.index, prevMaps: { malware: prevMap, ads: v1.ads.map }, nextLists: late, now: day(4 + PATCH_DAYS + 1) });
  assert.equal(r9.index.lists.malware.patches.length, 1);
  assert.equal(patchChain(r9.index.lists.malware, r1.index.lists.malware.version), null);

  const keep = filesToKeep(r9.index, prev.index);
  assert.ok(keep.includes('index.json'));
  assert.ok(keep.includes(prev.index.lists.malware.file.name), 'the previous whole list stays one more day');
  assert.ok(keep.includes(r9.index.lists.malware.patches[0].name));
  assert.ok(!keep.includes(r2.index.lists.malware.patches[0].name), 'expired patch is deleted');
});

test('release plan: unusual changes are held back', () => {
  assert.equal(gateReason('malware', 0, 500000), '');
  assert.equal(gateReason('malware', 1000, 800), '');
  assert.match(gateReason('malware', 1000, 600), /shrinks/);
  assert.match(gateReason('malware', 1000, 1600), /grows/);
  const big = { malware: { map: mapOf(Array.from({ length: 10 }, (_, i) => [`x${i}.com`, 'phishdestroy'])), order: ORDER } };
  const r1 = planRelease({ nextLists: big });
  const small = { malware: { map: mapOf([['x1.com', 'phishdestroy']]), order: ORDER } };
  const r2 = planRelease({ prevIndex: r1.index, prevMaps: { malware: big.malware.map }, nextLists: small });
  assert.equal(r2.gates.length, 1);
});

test('index signature: made in Node, checked with WebCrypto like the extension', async () => {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const { index } = planRelease({ nextLists: { ads: { map: mapOf([['ad.com', 'easylist-popup']]), order: ['easylist-popup'] } } });
  const fileText = signIndex(index, pem);
  assert.deepEqual(verifyIndex(fileText, pem), index);

  const { payload, signature } = JSON.parse(fileText);
  const key = await crypto.subtle.importKey('spki', Buffer.from(publicKeyBase64(pem), 'base64'), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const check = (text) => crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, Buffer.from(signature, 'base64'), new TextEncoder().encode(text));
  assert.equal(await check(payload), true);
  assert.equal(await check(payload.replace('"serial":', '"serial":1')), false);
  assert.throws(() => verifyIndex(JSON.stringify({ payload: payload.replace('"format":1', '"format":2'), signature }), pem), /bad signature/);
});
