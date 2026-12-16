// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// "What's new": when the update notice shows (background/news-core.js), and the release notes
// (options/news-data.js) stay in step with the manifest, both languages and both changelogs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { updateFlag, pendingVersion, NEWS_DAYS } from '../../extension/background/news-core.js';
import { NEWS, NEWS_KINDS, NEWS_SHOWN } from '../../extension/options/news-data.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...p) => readFile(join(root, ...p), 'utf8');
const json = async (...p) => JSON.parse(await read(...p));
const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 16, 12);

test('the notice is raised only by a real update to another version', () => {
  assert.deepEqual(updateFlag({ reason: 'update', previousVersion: '1.2.0' }, '1.3.0', NOW), { version: '1.3.0', since: NOW });
  assert.equal(updateFlag({ reason: 'install' }, '1.3.0', NOW), null);
  assert.equal(updateFlag({ reason: 'chrome_update', previousVersion: '1.2.0' }, '1.3.0', NOW), null);
  assert.equal(updateFlag({ reason: 'update', previousVersion: '1.3.0' }, '1.3.0', NOW), null, 'reload of the same version');
  assert.equal(updateFlag({ reason: 'update' }, '1.3.0', NOW), null);
  assert.equal(updateFlag(null, '1.3.0', NOW), null);
});

test('the notice lasts until seen or for NEWS_DAYS days, for this version only', () => {
  const flag = { version: '1.3.0', since: NOW };
  assert.equal(pendingVersion(flag, '1.3.0', NOW), '1.3.0');
  assert.equal(pendingVersion(flag, '1.3.0', NOW + NEWS_DAYS * DAY), '1.3.0');
  assert.equal(pendingVersion(flag, '1.3.0', NOW + NEWS_DAYS * DAY + 1), null);
  assert.equal(pendingVersion(flag, '1.3.1', NOW), null, 'another version');
  assert.equal(pendingVersion({ version: '1.3.0', since: NOW + 2 * DAY }, '1.3.0', NOW), null, 'from the future');
  assert.equal(pendingVersion({ version: '1.3.0', since: 'x' }, '1.3.0', NOW), null);
  assert.equal(pendingVersion(undefined, '1.3.0', NOW), null);
});

const semver = (v) => v.split('.').map(Number);
const newer = (a, b) => {
  const [x, y] = [semver(a), semver(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
};

test("What's new has the manifest's version first, newest to oldest, with valid dates", async () => {
  const manifest = await json('extension', 'manifest.json');
  assert.equal(NEWS[0].version, manifest.version, 'add the new version to options/news-data.js');
  assert.ok(NEWS.length >= 1 && NEWS_SHOWN >= 1);
  for (let i = 0; i < NEWS.length; i++) {
    const e = NEWS[i];
    assert.match(e.version, /^\d+\.\d+\.\d+$/);
    assert.match(e.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(!Number.isNaN(Date.parse(e.date + 'T00:00:00Z')), e.date);
    if (i > 0) {
      assert.ok(newer(NEWS[i - 1].version, e.version), `${NEWS[i - 1].version} before ${e.version}`);
      assert.ok(NEWS[i - 1].date >= e.date, `${NEWS[i - 1].version} date`);
    }
    const kinds = new Set(NEWS_KINDS.map(([k]) => k));
    for (const k of Object.keys(e)) assert.ok(['version', 'date', 'intro'].includes(k) || kinds.has(k), `${e.version}: unknown "${k}"`);
    assert.ok(e.intro || NEWS_KINDS.some(([k]) => (e[k] || []).length), `${e.version} has no text`);
  }
});

test("every text of What's new exists in English and Spanish", async () => {
  const en = await json('extension', '_locales', 'en', 'messages.json');
  const es = await json('extension', '_locales', 'es', 'messages.json');
  assert.deepEqual(Object.keys(en).sort(), Object.keys(es).sort(), 'both languages have the same messages');
  const keys = ['optNews', 'newsCurrent', 'newsNewTag', 'newsAll', 'popupUpdated', 'popupSeeNews', ...NEWS_KINDS.map(([, l]) => l)];
  for (const e of NEWS) {
    if (e.intro) keys.push(e.intro);
    for (const [k] of NEWS_KINDS) keys.push(...(e[k] || []));
  }
  for (const key of keys) {
    for (const [lang, m] of [['en', en], ['es', es]]) {
      assert.ok(m[key] && m[key].message.trim(), `${lang}: ${key}`);
    }
  }
});

test("every version in What's new has its entry, with the same date, in both changelogs", async () => {
  for (const file of ['CHANGELOG.md', 'CHANGELOG.es.md']) {
    const text = await read(file);
    for (const e of NEWS) {
      assert.match(text, new RegExp(`^## \\[${e.version.replace(/\./g, '\\.')}\\] – ${e.date}$`, 'm'), `${file}: ${e.version}`);
    }
  }
});
