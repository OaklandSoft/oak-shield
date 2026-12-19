// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — per-tab block counter, block log and toolbar icon state.
import { modeForUrl } from './settings.js';
import { sessionMap } from './session-map.js';

const LOG_LIMIT = 20;
const state = sessionMap('oakTabBlocks'); // tabId -> { count, log: [{url, reason, src, t}] }

chrome.runtime.onInstalled.addListener(() => {
  chrome.action.setBadgeBackgroundColor({ color: '#B91C1C' }).catch(() => {});
  if (chrome.action.setBadgeTextColor) chrome.action.setBadgeTextColor({ color: '#FFFFFF' }).catch(() => {});
});

function badgeText(n) {
  if (!n) return '';
  return n > 99 ? '99+' : String(n);
}

function paint(tabId) {
  const n = (state.map.get(tabId) || {}).count || 0;
  chrome.action.setBadgeText({ tabId, text: badgeText(n) }).catch(() => {});
}

let seq = 0;

const KINDS = new Set(['popup', 'redirect', 'download', 'clipboard', 'protocol', 'scam', 'push', 'phishing', 'overlay']);

/**
 * Adds a block to the tab's log and badge.
 * @param {number} tabId
 * @param {{ url?: string, reason?: string, src?: string, kind?: string, file?: string, token?: number }} block
 */
export async function recordBlocked(tabId, { url, reason, src, kind, file, token }) {
  await state.ready;
  const entry = {
    id: Date.now().toString(36) + '-' + (++seq).toString(36),
    url: String(url || '').slice(0, 2048),
    reason: String(reason || 'other').slice(0, 40),
    kind: KINDS.has(kind) ? kind : 'popup',
    src: src === 'page' ? 'page' : 'browser',
    t: Date.now(),
  };
  if (file) entry.file = String(file).slice(0, 200);
  if (Number.isInteger(token) && token > 0) entry.token = token; // a layer taken away by unblock.js
  const cur = state.map.get(tabId) || { count: 0, log: [] };
  const log = [entry, ...cur.log].slice(0, LOG_LIMIT);
  state.map.set(tabId, { count: cur.count + 1, log });
  state.save();
  paint(tabId);
  return entry;
}

export async function getEntry(tabId, id) {
  await state.ready;
  const cur = state.map.get(tabId);
  return (cur && cur.log.find((e) => e.id === id)) || null;
}

export async function resetTab(tabId) {
  await state.ready;
  if (state.map.delete(tabId)) state.save();
  paint(tabId);
}

export async function forgetTab(tabId) {
  await state.ready;
  if (state.map.delete(tabId)) state.save();
}

export async function getTabBlocks(tabId) {
  await state.ready;
  const cur = state.map.get(tabId) || { count: 0, log: [] };
  return { count: cur.count, log: cur.log.slice() };
}

const ICONS = {
  smart: { 16: 'icons/state/smart-16.png', 32: 'icons/state/smart-32.png' },
  strict: { 16: 'icons/state/strict-16.png', 32: 'icons/state/strict-32.png' },
  ask: { 16: 'icons/state/ask-16.png', 32: 'icons/state/ask-32.png' },
  off: { 16: 'icons/state/off-16.png', 32: 'icons/state/off-32.png' },
};

export async function refreshTabIcon(tabId, url) {
  const mode = await modeForUrl(url);
  chrome.action.setIcon({ tabId, path: ICONS[mode] || ICONS.smart }).catch(() => {});
}

export async function refreshAllIcons() {
  const tabs = await chrome.tabs.query({});
  await Promise.all(tabs.map((t) => (t.url ? refreshTabIcon(t.id, t.url) : null)));
}
