// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — "Ask before downloading": the question in a small window of OakShield's own.
 *
 * Why a window and not a notice inside the page: it works when OakShield cannot tell which page
 * started the download (a page can hide its address, see downloads.js), the page cannot cover or
 * imitate it, and several downloads wait in one list.
 *
 * Holding a download: the browser waits for onDeterminingFilename's answer before it saves the file,
 * but only for a short while (measured: about 15 s, then it saves it anyway). So a download is held
 * for HOLD_MS at most: an answer in time lets the same download go on (one-time links and files
 * made by the page keep working). Without an answer it is cancelled, and the question stays: a
 * later "Download" asks for the address again, and also lets the next download of that file from
 * that site through for a minute, in case the address only worked once.
 */
import { sessionMap } from './session-map.js';

export const HOLD_MS = 8000;
const RETRY_MS = 60000;
const MAX_WAITING = 20;
const ASK_PAGE = 'ask/ask.html';
const WINDOW_KEY = 'oakAskWindow';

// downloadId -> { id, file, from, page, program, url, held, at }. Session storage: the window reads it, and
// questions whose download was already cancelled survive a sleeping service worker.
const asks = sessionMap('oakDownloadAsks');
// downloadId -> resolve(answer) while the browser is still waiting. Memory only: the worker stays
// awake while it handles the event, and a resolver cannot be stored anyway.
const holding = new Map();
// "origin|file" -> until: the next download of that file from that site goes through (see above).
const retries = new Map();

const hostOf = (url) => {
  try {
    const u = new URL(/^blob:/i.test(url) ? url.slice(5) : url);
    return u.protocol === 'data:' ? '' : u.host;
  } catch (_) {
    return '';
  }
};
const retryKey = (url, file) => `${hostOf(url)}|${file}`;

/** "Download" pressed after the download had been cancelled: the next try of this file passes. */
export function takeRetry(url, file) {
  const key = retryKey(url, file);
  const until = retries.get(key);
  if (!until) return false;
  retries.delete(key);
  return until > Date.now();
}

async function openWindow() {
  const r = await chrome.storage.session.get(WINDOW_KEY);
  const id = r[WINDOW_KEY];
  if (typeof id === 'number' && Number.isInteger(id)) {
    try {
      await chrome.windows.update(id, { focused: true, drawAttention: true });
      return;
    } catch (_) { /* closed */ }
  }
  const width = 460;
  const height = 340; // a first guess: the window then takes the height of its content (ask/ask.js)
  let pos = {};
  try {
    const w = await chrome.windows.getLastFocused();
    if (Number.isInteger(w.left) && Number.isInteger(w.width)) {
      pos = { left: Math.round(w.left + (w.width - width) / 2), top: Math.round(w.top + Math.max(40, (w.height - height) / 3)) };
    }
  } catch (_) { /* no window: let the browser place it */ }
  const win = await chrome.windows.create({ url: chrome.runtime.getURL(ASK_PAGE), type: 'popup', width, height, focused: true, ...pos });
  await chrome.storage.session.set({ [WINDOW_KEY]: win.id });
}

/**
 * Ask about a download the browser is waiting for. Resolves 'allow' (let it go on) or 'deny'
 * (cancel it); after HOLD_MS without an answer, 'later' (cancel it, the question stays).
 * @param {chrome.downloads.DownloadItem} item
 * @param {{ file: string, page: string, program: boolean }} info  file name, the site of the page (when
 *   known), and whether it is a program or script
 * @returns {Promise<'allow'|'deny'|'later'>}
 */
export async function askAbout(item, info) {
  await asks.ready;
  if (asks.map.size >= MAX_WAITING) return 'deny'; // a page flooding downloads
  const url = item.finalUrl || item.url || '';
  asks.map.set(item.id, { id: item.id, file: info.file, from: hostOf(url), page: info.page, program: info.program, url, held: true, at: Date.now() });
  asks.save();
  const answer = new Promise((resolve) => {
    holding.set(item.id, resolve);
    setTimeout(() => resolve('later'), HOLD_MS);
  });
  openWindow().catch((e) => console.error('OakShield ask window:', e));
  const a = await answer;
  holding.delete(item.id);
  const entry = asks.map.get(item.id);
  if (a === 'later' && entry) asks.map.set(item.id, { ...entry, held: false });
  else asks.map.delete(item.id);
  asks.save();
  return a;
}

/** What the window shows. */
export async function listAsks() {
  await asks.ready;
  return [...asks.map.values()]
    .sort((a, b) => a.at - b.at)
    .map(({ id, file, from, page, program, held }) => ({ id, file, from, page, program, held: held && holding.has(id) }));
}

/**
 * The user's answer in the window. A held download simply goes on or is cancelled; one that was
 * already cancelled is asked for again (and its next try allowed).
 * @returns {Promise<{ ok: true, again?: boolean, retry?: boolean }>}
 */
export async function answerAsk(id, allow) {
  await asks.ready;
  const entry = asks.map.get(id);
  if (!entry) return { ok: true };
  const resolve = holding.get(id);
  if (resolve) {
    resolve(allow ? 'allow' : 'deny');
    return { ok: true };
  }
  asks.map.delete(id);
  asks.save();
  if (!allow) return { ok: true };
  if (/^https?:/i.test(entry.url)) {
    try {
      await chrome.downloads.download({ url: entry.url }); // marked as ours: not asked again
      return { ok: true, again: true };
    } catch (_) { /* fall through: the page has to start it again */ }
  }
  // Made by the page (blob:/data:), or the address cannot be asked for again: the next try passes.
  retries.set(retryKey(entry.url, entry.file), Date.now() + RETRY_MS);
  return { ok: true, retry: true };
}

/** The window was closed: every question still open is a "no". */
async function onWindowClosed(windowId) {
  const r = await chrome.storage.session.get(WINDOW_KEY);
  if (r[WINDOW_KEY] !== windowId) return;
  await chrome.storage.session.remove(WINDOW_KEY);
  await asks.ready;
  for (const [id, resolve] of holding) { resolve('deny'); holding.delete(id); }
  asks.map.clear();
  asks.save();
}

export function installDownloadAsk() {
  chrome.windows.onRemoved.addListener((windowId) => { onWindowClosed(windowId).catch(() => {}); });
  // Cancelled from the browser's own download list while we were asking: the question goes away.
  chrome.downloads.onChanged.addListener((d) => {
    if (!d.state || d.state.current !== 'interrupted') return;
    const resolve = holding.get(d.id);
    if (resolve) resolve('deny');
  });
}
