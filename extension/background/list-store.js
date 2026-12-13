// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — the downloaded block lists, kept in the extension's own IndexedDB (gzipped canonical
 * text, see list-format.js; chrome.storage.local is too small for them). Only the next update reads
 * them back, to apply that day's patch; the browser keeps the rules built from them.
 */
import { parseList } from './list-format.js';

const DB_NAME = 'oakshield-lists';
const STORE = 'lists';
let dbPromise = null;

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { dbPromise = null; reject(req.error); };
    });
  }
  return dbPromise;
}

async function run(mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = tx.onabort = () => reject(tx.error || new Error('storage error'));
  });
}

/** { version, sha256, order, gz: ArrayBuffer } or undefined. */
export const getStoredList = (id) => run('readonly', (s) => s.get(id));
export const putStoredList = (id, rec) => run('readwrite', (s) => s.put(rec, id));

export async function gzipText(text) {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

export async function gunzipText(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

export async function sha256Hex(data) {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('');
}

// The last list read or written, so building its rules right after an update does not read and
// unpack it again (gone when the service worker sleeps).
let recent = null;
export function rememberList(id, version, map, order) { recent = { id, version, map, order }; }

/** The stored list `id` at `version` as { map, order }, or null if it is not there. */
export async function loadList(id, version) {
  if (recent && recent.id === id && recent.version === version) return { map: recent.map, order: recent.order };
  const rec = await getStoredList(id);
  if (!rec || rec.version !== version) return null;
  const { map } = parseList(await gunzipText(rec.gz));
  return { map, order: rec.order || [] };
}

// ---- the date of the lists shipped inside the extension ----------------------------------------
let bundledPromise = null;
export function bundledLists() {
  if (!bundledPromise) {
    bundledPromise = fetch(chrome.runtime.getURL('rules/meta.json')).then((r) => r.json())
      .catch(() => ({ generated: '', rulesets: {} }));
  }
  return bundledPromise;
}

/** A downloaded list replaces the bundled one only if it is at least as recent. */
export const newerThanBundled = (dl, bundled) => !!dl && String(dl.published).slice(0, 10) >= String(bundled.generated || '');
