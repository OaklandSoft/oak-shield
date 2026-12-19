// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// The texts of the extension: every text it asks for exists, in English and in Spanish, and both
// languages take the same values ($1, $2…), so no page ever shows a message key or a lost value.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ext = join(root, 'extension');
const json = async (...p) => JSON.parse(await readFile(join(ext, ...p), 'utf8'));

async function files(dir, re) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'generated' && e.name !== '_locales') out.push(...await files(p, re)); } else if (re.test(e.name)) out.push(p);
  }
  return out;
}

// Keys the extension asks for by name: data-i18n="key" in pages, t('key') and
// chrome.i18n.getMessage('key') in scripts, __MSG_key__ in the manifest.
async function usedKeys() {
  const used = new Map(); // key -> first file
  const add = (key, file) => { if (!used.has(key)) used.set(key, relative(root, file)); };
  for (const f of await files(ext, /\.html$/)) {
    for (const m of (await readFile(f, 'utf8')).matchAll(/data-i18n="([^"]+)"/g)) add(m[1], f);
  }
  for (const f of await files(ext, /\.js$/)) {
    for (const m of (await readFile(f, 'utf8')).matchAll(/\b(?:t|getMessage)\(\s*['"]([A-Za-z0-9_]+)['"]/g)) add(m[1], f);
  }
  const manifestFile = join(ext, 'manifest.json');
  for (const m of (await readFile(manifestFile, 'utf8')).matchAll(/__MSG_([A-Za-z0-9_]+)__/g)) add(m[1], manifestFile);
  return used;
}

const values = (message) => [...new Set(message.match(/\$\d/g) || [])].sort();

test('i18n: both languages have the same texts, none empty, with the same $1, $2…', async () => {
  const en = await json('_locales', 'en', 'messages.json');
  const es = await json('_locales', 'es', 'messages.json');
  assert.deepEqual(Object.keys(es).sort(), Object.keys(en).sort(), 'the same keys in en and es');
  for (const [key, { message }] of Object.entries(en)) {
    assert.ok(message && message.trim(), `en: ${key} is empty`);
    assert.ok(es[key].message && es[key].message.trim(), `es: ${key} is empty`);
    assert.deepEqual(values(es[key].message), values(message), `${key}: en and es take different values`);
  }
});

test('i18n: every text the pages, scripts and manifest ask for exists', async () => {
  const en = await json('_locales', 'en', 'messages.json');
  const used = await usedKeys();
  assert.ok(used.size > 100, `found only ${used.size} keys: is the search still right?`);
  const missing = [...used].filter(([key]) => !en[key] && !key.startsWith('@@')).map(([key, file]) => `${key} (${file})`);
  assert.deepEqual(missing, [], 'texts asked for that do not exist');
});
