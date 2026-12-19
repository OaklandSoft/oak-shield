// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — block-list updates (published every 6 hours). The lists published by .github/workflows/lists.yml are
 * downloaded from GitHub; no request carries anything about the user (no cookies, no ids, nothing
 * about the pages they visit).
 *
 *   1. index.json: its signature must match LISTS_PUBLIC_KEY, and its serial must not be older
 *      than the last one accepted (an old index cannot be replayed).
 *   2. For each list that changed: the day's patches when the stored version is at most 14 days
 *      old, else the whole list. Every file must match the hash in the signed index, and the list
 *      that results must match the signed hash of the whole list (a patch that does not fit falls
 *      back to the whole list).
 *   3. The new list is stored (list-store.js) and lists.js rebuilds its rules.
 *
 * The bundled lists (rules/*.json) stay in the extension: they are used until a newer list has
 * been downloaded, and again if a newer version of the extension ships newer ones.
 */
import { LISTS_URL, LISTS_PUBLIC_KEY, FIRST_CHECK_DELAY_MIN } from './list-config.js';
import { LIST_IDS, parseList, serializeList, applyPatch, isSourceId, patchChain } from './list-format.js';
import {
  getStoredList, putStoredList, gzipText, gunzipText, sha256Hex, rememberList, bundledLists, newerThanBundled,
} from './list-store.js';
import { getToggles } from './settings.js';
import { syncRulesets } from './lists.js';

const ALARM = 'oak-lists';
const ALARM_SOON = 'oak-lists-soon';
// The lists are published every 6 hours; each browser checks as often.
const PERIOD_MIN = 6 * 60;
const MAX_INDEX_BYTES = 1024 * 1024;
const MAX_FILE_BYTES = 64 * 1024 * 1024;
const FILE_RE = /^[a-z0-9-]{1,80}\.(txt|patch)\.gz$/;
const HEX_RE = /^[0-9a-f]{64}$/;

/** An update failure with a short code the settings page can explain. */
class UpdateError extends Error {
  constructor(code, detail = '') { super(detail ? `${code}: ${detail}` : code); this.code = code; }
}

// ---- progress, shown live by the settings page -------------------------------------------------
let progress = { phase: 'idle' };
let lastSent = 0;
function setProgress(p, force = true) {
  progress = { ...p, at: Date.now() };
  if (!force && Date.now() - lastSent < 150) return;
  lastSent = Date.now();
  chrome.runtime.sendMessage({ type: 'oak:listProgress', progress }).catch(() => {}); // no page open
}
export const getListProgress = () => progress;

// ---- downloads ---------------------------------------------------------------------------------
async function download(name, size, onBytes) {
  let res;
  try {
    res = await fetch(LISTS_URL + name, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
  } catch (_) {
    throw new UpdateError('network');
  }
  if (!res.ok) throw new UpdateError('http', String(res.status));
  const reader = res.body.getReader();
  const chunks = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.length;
    if (received > size) { reader.cancel().catch(() => {}); throw new UpdateError('integrity', name + ' is too large'); }
    chunks.push(value);
    onBytes(value.length);
  }
  const out = new Uint8Array(received);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

async function downloadChecked(file, onBytes) {
  const bytes = await download(file.name, file.size, onBytes);
  if (bytes.length !== file.size || await sha256Hex(bytes) !== file.sha256) throw new UpdateError('integrity', file.name);
  return bytes;
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

let keyPromise = null;
function publicKey() {
  if (!keyPromise) {
    keyPromise = crypto.subtle.importKey('spki', base64ToBytes(LISTS_PUBLIC_KEY), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  }
  return keyPromise;
}

const validFile = (f) => !!f && typeof f.name === 'string' && FILE_RE.test(f.name) && HEX_RE.test(f.sha256) &&
  Number.isInteger(f.size) && f.size > 0 && f.size <= MAX_FILE_BYTES;

function validEntry(e) {
  return !!e && Number.isInteger(e.version) && e.version > 0 && HEX_RE.test(e.sha256) && typeof e.published === 'string' &&
    !Number.isNaN(Date.parse(e.published)) && Number.isInteger(e.domains) && Array.isArray(e.sources) &&
    e.sources.every(isSourceId) && validFile(e.file) && Array.isArray(e.patches || []) &&
    (e.patches || []).every((p) => validFile(p) && Number.isInteger(p.from) && Number.isInteger(p.to));
}

async function fetchIndex() {
  const bytes = await download('index.json', MAX_INDEX_BYTES, () => {});
  let file;
  try { file = JSON.parse(new TextDecoder().decode(bytes)); } catch (_) { throw new UpdateError('format', 'index'); }
  if (!file || typeof file.payload !== 'string' || typeof file.signature !== 'string') throw new UpdateError('format', 'index');
  let ok = false;
  try {
    ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, await publicKey(),
      base64ToBytes(file.signature), new TextEncoder().encode(file.payload));
  } catch (_) { ok = false; }
  if (!ok) throw new UpdateError('signature');
  const index = JSON.parse(file.payload);
  if (index.format !== 1 || !Number.isInteger(index.serial) || !index.lists || typeof index.lists !== 'object') {
    throw new UpdateError('format', 'index');
  }
  return index;
}

export async function getListMeta() {
  const { listUpdate } = /** @type {Record<string, any>} */ (await chrome.storage.local.get('listUpdate'));
  return listUpdate && typeof listUpdate === 'object' ? listUpdate : { lists: {} };
}

function countChanges(before, after) {
  let added = 0, removed = 0;
  for (const [d, src] of after) if (before.get(d) !== src) added++;
  for (const [d, src] of before) if (after.get(d) !== src) removed++;
  return { added, removed };
}

// ---- one update --------------------------------------------------------------------------------
async function updateList(plan, bytesSoFar) {
  const { id, entry, cur, chain } = plan;
  if (chain) {
    try {
      const rec = await getStoredList(id);
      if (!rec || rec.version !== cur.version) throw new Error('stored list missing');
      const files = [];
      for (const p of chain) files.push(await downloadChecked(p, bytesSoFar));
      setProgress({ phase: 'verifying' });
      const { map } = parseList(await gunzipText(rec.gz));
      let added = 0, removed = 0;
      for (const f of files) {
        const r = applyPatch(map, await gunzipText(f));
        added += r.added;
        removed += r.removed;
      }
      const text = serializeList(map, entry.sources);
      if (await sha256Hex(text) !== entry.sha256) throw new Error('patched list does not match');
      return { map, gz: await gzipText(text), added, removed };
    } catch (e) {
      if (e instanceof UpdateError && e.code === 'network') throw e;
      plan.fallback = true; // the whole list instead
    }
  }
  const bytes = await downloadChecked(entry.file, bytesSoFar);
  setProgress({ phase: 'verifying' });
  const text = await gunzipText(bytes);
  if (await sha256Hex(text) !== entry.sha256) throw new UpdateError('integrity', entry.file.name);
  let map;
  try { ({ map } = parseList(text)); } catch (_) { throw new UpdateError('format', entry.file.name); }
  let before = null;
  if (cur) {
    const rec = await getStoredList(id).catch(() => null);
    if (rec) before = parseList(await gunzipText(rec.gz)).map;
  }
  const changes = before ? countChanges(before, map) : { added: map.size, removed: 0 };
  return { map, gz: bytes.buffer, ...changes };
}

async function runUpdate() {
  const meta = await getListMeta();
  // Extension API calls keep the service worker awake during a long download.
  const keepAlive = setInterval(() => chrome.runtime.getPlatformInfo().catch(() => {}), 20000);
  try {
    setProgress({ phase: 'checking' });
    const index = await fetchIndex();
    if (meta.serial && index.serial < meta.serial) throw new UpdateError('stale');
    const bundled = await bundledLists();
    const plans = [];
    for (const id of LIST_IDS) {
      const entry = index.lists[id];
      if (!validEntry(entry)) continue;
      const cur = meta.lists && meta.lists[id];
      if (cur && cur.version === entry.version && cur.sha256 === entry.sha256) continue;
      if (!cur && !newerThanBundled(entry, bundled)) continue;
      let chain = cur ? patchChain(entry, cur.version) : null;
      if (chain && chain.reduce((s, p) => s + p.size, 0) >= entry.file.size) chain = null;
      plans.push({ id, entry, cur, chain });
    }

    let total = plans.reduce((s, p) => s + (p.chain ? p.chain.reduce((a, c) => a + c.size, 0) : p.entry.file.size), 0);
    let done = 0;
    const onBytes = (n) => { done += n; setProgress({ phase: 'downloading', done, total }, false); };
    const results = [];
    for (const plan of plans) {
      setProgress({ phase: 'downloading', done, total });
      const fellBack = () => { if (plan.fallback && !plan.counted) { plan.counted = true; total += plan.entry.file.size; } };
      const res = await updateList(plan, (n) => { fellBack(); onBytes(n); });
      results.push({ plan, res });
    }

    let added = 0, removed = 0;
    if (results.length) {
      setProgress({ phase: 'applying' });
      const lists = { ...(meta.lists || {}) };
      for (const { plan, res } of results) {
        const e = plan.entry;
        await putStoredList(plan.id, { version: e.version, sha256: e.sha256, order: e.sources, gz: res.gz });
        rememberList(plan.id, e.version, res.map, e.sources);
        const bySource = {};
        for (const s of e.sources) if (e.bySource && Number.isInteger(e.bySource[s])) bySource[s] = e.bySource[s];
        lists[plan.id] = { version: e.version, sha256: e.sha256, published: e.published, domains: res.map.size, sources: e.sources, bySource };
        added += res.added;
        removed += res.removed;
      }
      await chrome.storage.local.set({ listUpdate: { ...meta, lists, serial: index.serial, lastCheck: Date.now(), lastSuccess: Date.now(), lastError: '' } });
      await syncRulesets();
    } else {
      await chrome.storage.local.set({ listUpdate: { ...meta, serial: Math.max(meta.serial || 0, index.serial), lastCheck: Date.now(), lastSuccess: Date.now(), lastError: '' } });
    }
    setProgress(results.length ? { phase: 'done', added, removed } : { phase: 'done', upToDate: true });
  } catch (e) {
    const code = e instanceof UpdateError ? e.code : 'other';
    console.warn('OakShield: list update failed', e);
    const fresh = await getListMeta();
    await chrome.storage.local.set({ listUpdate: { ...fresh, lastCheck: Date.now(), lastError: code } }).catch(() => {});
    setProgress({ phase: 'error', code });
  } finally {
    clearInterval(keepAlive);
  }
}

let running = null;
/** Checks now (one check at a time: a second call joins the running one). */
export function checkLists() {
  if (!running) running = runUpdate().finally(() => { running = null; });
  return running;
}

// ---- schedule ----------------------------------------------------------------------------------
async function onAlarm(alarm) {
  if (alarm.name !== ALARM && alarm.name !== ALARM_SOON) return;
  if (!(await getToggles()).listAutoUpdate) return;
  await checkLists();
}

export function installListUpdates() {
  chrome.alarms.onAlarm.addListener((a) => { onAlarm(a).catch((e) => console.error('OakShield: list update failed', e)); });
}

/** On install and browser start: the 6-hour alarm (also replacing an older 12-hour one), and a
 * check soon if the last good one is older than that. */
export async function scheduleListUpdates() {
  const alarm = await chrome.alarms.get(ALARM);
  if (!alarm || alarm.periodInMinutes !== PERIOD_MIN) await chrome.alarms.create(ALARM, { delayInMinutes: PERIOD_MIN, periodInMinutes: PERIOD_MIN });
  const meta = await getListMeta();
  if (Date.now() - (meta.lastSuccess || 0) > PERIOD_MIN * 60 * 1000) await chrome.alarms.create(ALARM_SOON, { delayInMinutes: FIRST_CHECK_DELAY_MIN });
}

/** What the settings page shows: per list the source in use, sizes and dates, and the last check. */
export async function getListStatus() {
  const [meta, bundled, { listRules }] = await Promise.all([getListMeta(), bundledLists(), chrome.storage.local.get('listRules')]);
  const lists = {};
  for (const id of LIST_IDS) {
    const dl = meta.lists && meta.lists[id];
    const b = (bundled.rulesets && bundled.rulesets[id]) || null;
    if (newerThanBundled(dl, bundled)) lists[id] = { from: 'download', domains: dl.domains, sources: dl.sources, date: dl.published };
    else if (b) lists[id] = { from: 'bundled', domains: b.domains, sources: b.sources || [], date: bundled.generated };
  }
  return {
    lists, lastCheck: meta.lastCheck || 0, lastSuccess: meta.lastSuccess || 0, lastError: meta.lastError || '',
    active: listRules || {}, progress,
  };
}
