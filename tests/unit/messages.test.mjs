// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// The messages between the parts of the extension match their list (background/message-types.js):
// a renamed, forgotten or misrouted message, or one with a field nobody reads, fails here and not
// in the browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';
import { MESSAGES, NEEDS_PIN } from '../../extension/background/message-types.js';

const ext = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'extension');
const REGISTRY = 'background/message-types.js';
// Where each part's code lives.
const FOLDER = { popup: 'popup', options: 'options', blocked: 'blocked', ask: 'ask', pin: 'ui', content: 'content', background: 'background' };

async function sources(dir = ext) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'generated') out.push(...await sources(p)); } else if (e.name.endsWith('.js')) {
      const file = relative(ext, p).split('\\').join('/');
      if (file !== REGISTRY) out.push({ file, folder: file.split('/')[0], text: await readFile(p, 'utf8') });
    }
  }
  return out;
}

// Top-level keys of the object literal that starts at text[i] ("{").
function keysAt(text, i) {
  const keys = [];
  let depth = 0, cur = '', quote = null;
  for (let j = i; j < text.length; j++) {
    const c = text[j];
    if (quote) { if (c === '\\') j++; else if (c === quote) quote = null; continue; }
    if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
    if ('([{'.includes(c)) { if (++depth === 1) continue; }
    if (')]}'.includes(c) && --depth === 0) { keys.push(cur); break; }
    if (depth === 1) { if (c === ',') { keys.push(cur); cur = ''; } else cur += c; }
  }
  return keys.map((k) => k.split(':')[0].trim()).filter((k) => k && k !== 'type' && !k.startsWith('...'));
}

const HANDLER = /(?:case\s+|[!=]==\s*)'(oak:[A-Za-z]+)'/g;

async function usage() {
  const files = await sources();
  const used = new Map(); // type -> { sentIn: Set<folder>, handledIn: Set<folder>, fields: Set, where }
  const of = (type, file) => {
    if (!used.has(type)) used.set(type, { sentIn: new Set(), handledIn: new Set(), fields: new Set(), where: file });
    return used.get(type);
  };
  for (const { file, folder, text } of files) {
    const handlerAt = new Set();
    for (const h of text.matchAll(HANDLER)) {
      of(h[1], file).handledIn.add(folder);
      handlerAt.add(h.index + h[0].indexOf("'"));
    }
    for (const s of text.matchAll(/'(oak:[A-Za-z]+)'/g)) {
      if (handlerAt.has(s.index)) continue;
      // Not an answer: a message being sent (or, in the background, the PIN list, now in the registry).
      of(s[1], file).sentIn.add(folder);
    }
    for (const o of text.matchAll(/\{\s*type:\s*'(oak:[A-Za-z]+)'/g)) {
      for (const k of keysAt(text, o.index)) of(o[1], file).fields.add(k);
    }
  }
  return used;
}

test('messages: every message the code uses is in the list, and every listed one is used', async () => {
  const used = await usage();
  const unknown = [...used].filter(([type]) => !MESSAGES[type]).map(([type, u]) => `${type} (${u.where})`);
  assert.deepEqual(unknown, [], 'add these to background/message-types.js');
  const unused = Object.keys(MESSAGES).filter((type) => !used.has(type));
  assert.deepEqual(unused, [], 'listed but never used');
});

test('messages: each one is sent and answered by the parts the list names', async () => {
  const used = await usage();
  const problems = [];
  for (const [type, def] of Object.entries(MESSAGES)) {
    const u = used.get(type);
    if (!u) continue;
    const from = new Set(def.from.map((p) => FOLDER[p]));
    const to = new Set(def.to.map((p) => FOLDER[p]));
    if (![...u.sentIn].some((f) => from.has(f))) problems.push(`${type}: never sent by ${def.from.join('/')}`);
    for (const f of u.sentIn) if (!from.has(f) && !(f === 'background' && def.pin)) problems.push(`${type}: sent from ${f}/, not listed`);
    for (const p of def.to) if (!u.handledIn.has(FOLDER[p])) problems.push(`${type}: nobody answers it in ${FOLDER[p]}/`);
    for (const f of u.handledIn) if (!to.has(f)) problems.push(`${type}: answered in ${f}/, not listed`);
  }
  assert.deepEqual(problems, []);
});

test('messages: they carry only the data the list names', async () => {
  const used = await usage();
  const problems = [];
  for (const [type, u] of used) {
    const def = MESSAGES[type];
    if (!def) continue;
    for (const k of u.fields) if (!def.data.includes(k)) problems.push(`${type} carries "${k}"`);
  }
  assert.deepEqual(problems, [], 'add the field to the list, or stop sending it');
});

const FREE = new Set(['oak:setPin', 'oak:removePin', 'oak:removeOverlays']);

test('messages: the PIN rule covers every change of settings, and only what goes to the background', () => {
  for (const type of NEEDS_PIN) assert.deepEqual(MESSAGES[type].to, ['background'], type);
  for (const [type, def] of Object.entries(MESSAGES)) {
    assert.ok(Array.isArray(def.data) && def.what, type);
    // Anything that changes a setting must ask for the PIN. Not settings: the PIN's own messages
    // (they check it themselves) and the popup's one-off "remove overlay" tool.
    if (/^oak:(set|remove|clear|import|reset|blockTab)/.test(type) && !FREE.has(type)) {
      assert.equal(def.pin, true, `${type} changes settings: it needs "pin"`);
    }
  }
});
