// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeBackup, buildBackup, isValidSiteKey, sanitizeToggles, MAX_ALLOWED_PER_SITE } from '../../extension/background/schema.js';

const wrap = (settings, extra = {}) => ({ app: 'OakShield', format: 1, settings, ...extra });

test('schema: site keys', () => {
  for (const ok of ['example.com', 'a-b.example.co.uk', 'localhost', '127.0.0.1']) assert.ok(isValidSiteKey(ok), ok);
  for (const bad of ['', 'Example.com', 'exa mple.com', 'a/b', '*.x.com', 'x.com.', '.x.com', 'é.com', 'x'.repeat(254), 5, null]) {
    assert.ok(!isValidSiteKey(bad), String(bad));
  }
});

test('schema: rejects things that are not an OakShield backup', () => {
  for (const bad of [null, [], 'x', {}, { app: 'Other', format: 1, settings: {} }, { app: 'OakShield', format: 1 },
    { app: 'OakShield', format: 99, settings: {} }, { app: 'OakShield', format: '1', settings: {} }, { app: 'OakShield', format: 1, settings: [] }]) {
    assert.throws(() => sanitizeBackup(bad), String(JSON.stringify(bad)));
  }
});

test('schema: keeps valid settings and drops invalid ones', () => {
  // Parsed from text like a real file, so "__proto__" is an own key (prototype-pollution attempt).
  const text = JSON.stringify(wrap({
    defaultMode: 'strict',
    siteModes: { 'a.com': 'ask', 'b.com': 'strict', 'BAD KEY': 'off', 'c.com': 'evil', 'd.com': 'off' },
    noticeMode: 'all',
    noticeMuted: { 'e.com': true, 'f.com': 'yes', '../x': true },
    allowedDestinations: { 'g.com': ['h.com', 'h.com', 'Bad', 'i.com'], 'j.com': 'nope' },
    toggles: { unknown: true },
    pin: { hash: 'x' },
  })).replace('"pin"', '"__proto__":{"polluted":true},"pin"');
  const { settings, dropped } = sanitizeBackup(JSON.parse(text));
  assert.equal(settings.defaultMode, 'strict');
  // b.com equals the new default and needs no entry.
  assert.deepEqual(settings.siteModes, { 'a.com': 'ask', 'd.com': 'off' });
  assert.equal(settings.noticeMode, 'all');
  assert.deepEqual(settings.noticeMuted, { 'e.com': true });
  assert.deepEqual(settings.allowedDestinations, { 'g.com': ['h.com', 'i.com'] });
  assert.deepEqual(settings.toggles, {});
  assert.ok(!('pin' in settings));
  assert.equal({}.polluted, undefined);
  assert.equal(Object.getPrototypeOf(settings), Object.prototype);
  // BAD KEY, c.com, f.com, ../x, duplicate h.com, Bad, j.com, toggles.unknown, __proto__, pin
  assert.equal(dropped, 10);
});

test('schema: "off" cannot be the default and bad notice modes are dropped', () => {
  const { settings, dropped } = sanitizeBackup(wrap({ defaultMode: 'off', noticeMode: 'loud' }));
  assert.ok(!('defaultMode' in settings));
  assert.ok(!('noticeMode' in settings));
  assert.equal(dropped, 2);
});

test('schema: size limits per site', () => {
  const many = Array.from({ length: MAX_ALLOWED_PER_SITE + 5 }, (_, i) => `d${i}.com`);
  const { settings, dropped } = sanitizeBackup(wrap({ allowedDestinations: { 'a.com': many } }));
  assert.equal(settings.allowedDestinations['a.com'].length, MAX_ALLOWED_PER_SITE);
  assert.equal(dropped, 5);
});

test('schema: toggles keep only known boolean switches', () => {
  assert.deepEqual(sanitizeToggles({ a: true, b: 'x', c: false }, { a: false, b: true }), { a: true });
  assert.deepEqual(sanitizeToggles('nope', { a: true }), {});
});

test('schema: export → import round trip', () => {
  const s = { defaultMode: 'ask', siteModes: { 'x.com': 'off' }, noticeMode: 'none', noticeMuted: { 'y.com': true },
    allowedDestinations: { 'x.com': ['z.com'] }, toggles: {} };
  const backup = JSON.parse(JSON.stringify(buildBackup(s, '1.0.0', new Date(0))));
  assert.equal(backup.exported, '1970-01-01T00:00:00.000Z');
  const { settings, dropped } = sanitizeBackup(backup);
  assert.equal(dropped, 0);
  assert.deepEqual(settings, s);
});

test('schema: site sets (push allowed, trusted, automatic overlays, HTTPS exceptions, own block list) keep only valid sites set to true', () => {
  for (const key of ['pushAllowed', 'phishingTrusted', 'autoOverlay', 'httpsExceptions', 'userBlocked']) {
    const { settings, dropped } = sanitizeBackup(wrap({ [key]: { 'a.com': true, 'b.com': 'yes', 'BAD': true, '127.0.0.1': true } }));
    assert.deepEqual(settings[key], { 'a.com': true, '127.0.0.1': true }, key);
    assert.equal(dropped, 2, key);
    assert.equal(sanitizeBackup(wrap({ [key]: ['a.com'] })).dropped, 1, key);
  }
  assert.equal(sanitizeToggles({ cosmetic: false }).cosmetic, false);
});

test('schema: "Ask before downloading" keeps only its three answers, and is part of backup and reset', async () => {
  const { SETTINGS_KEYS, RESET_KEYS } = await import('../../extension/background/schema.js');
  for (const v of ['programs', 'all', 'never']) {
    const { settings, dropped } = sanitizeBackup(wrap({ downloadAsk: v }));
    assert.equal(settings.downloadAsk, v);
    assert.equal(dropped, 0);
  }
  for (const bad of ['always', true, null, 3]) {
    const { settings, dropped } = sanitizeBackup(wrap({ downloadAsk: bad }));
    assert.ok(!('downloadAsk' in settings), String(bad));
    assert.equal(dropped, 1);
  }
  assert.ok(SETTINGS_KEYS.includes('downloadAsk'));
  assert.ok(RESET_KEYS.includes('downloadAsk'));
});
