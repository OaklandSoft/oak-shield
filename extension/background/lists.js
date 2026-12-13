// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — network block lists (declarativeNetRequest static rulesets, built by
 * scripts/build-lists.mjs). Requests to listed domains never leave the browser: pages and frames
 * are redirected to OakShield's warning page, other requests fail.
 *
 * The rulesets redirect to a fixed extension path, which loses the address that was blocked, so
 * the address is taken from webRequest.onBeforeRedirect (observe-only) and kept per tab. The
 * warning page asks for it; "Continue at my own risk" adds a session-scoped allow rule for that
 * host (gone when the browser closes) and opens the address.
 */
import { getToggles } from './settings.js';
import { sessionMap } from './session-map.js';
import { expectNavigation } from './nav-state.js';
import { addSessionException } from './https.js';
import { getUserBlocked, setUserBlocked } from './user-list.js';

export const BLOCKED_PAGE = chrome.runtime.getURL('blocked/blocked.html');
export const RULESET_TOGGLES = Object.freeze({ malware: 'listMalware', ads: 'listAds' });
const RECORD_TTL_MS = 15 * 60 * 1000;
const EXCEPTION_PRIORITY = 100;
const MAX_EXCEPTIONS = 500;
const ALL_TYPES = ['main_frame', 'sub_frame', 'script', 'xmlhttprequest', 'image', 'media', 'object', 'websocket',
  'stylesheet', 'font', 'ping', 'other'];

const blocked = sessionMap('oakListBlocks'); // tabId -> { url, list, src, t }

let chain = Promise.resolve();
// Serialised: rapid toggling must not interleave enable/disable calls.
export function syncRulesets() {
  chain = chain.then(doSync, doSync);
  return chain;
}

async function doSync() {
  const toggles = await getToggles();
  const enable = [];
  const disable = [];
  for (const [id, key] of Object.entries(RULESET_TOGGLES)) (toggles[key] ? enable : disable).push(id);
  await chrome.declarativeNetRequest.updateEnabledRulesets({ enableRulesetIds: enable, disableRulesetIds: disable });
}

function listOf(redirectUrl) {
  try {
    const list = new URL(redirectUrl).searchParams.get('list');
    return list === 'ads' || list === 'user' ? list : 'malware';
  } catch (_) {
    return 'malware';
  }
}

// The list's source, named by the rule's redirect (&src=<id>), picks where "Is this a mistake?" goes.
function srcOf(redirectUrl) {
  try {
    const src = new URL(redirectUrl).searchParams.get('src') || '';
    return /^[a-z0-9-]{1,40}$/.test(src) ? src : '';
  } catch (_) {
    return '';
  }
}

export async function getBlockedInfo(tabId) {
  await blocked.ready;
  const r = blocked.map.get(tabId);
  if (!r || Date.now() - r.t > RECORD_TTL_MS) return null;
  let host = '';
  try { host = new URL(r.url).hostname; } catch (_) { /* ignore */ }
  return { url: r.url, list: r.list, src: r.src || '', host };
}

/** Phase 6: the https:// version of an upgraded page failed: show the warning page for it. */
export async function showHttpsFallback(tabId, httpUrl) {
  await blocked.ready;
  blocked.map.set(tabId, { url: httpUrl, list: 'https', t: Date.now() });
  blocked.save();
  const page = BLOCKED_PAGE + '?list=https';
  expectNavigation(tabId, page);
  await chrome.tabs.update(tabId, { url: page }).catch(() => {});
}

/** "Continue at my own risk": allow this host until the browser closes, then open the address. */
export async function continueBlocked(tabId) {
  const info = await getBlockedInfo(tabId);
  // The user's own list is not "continued" past: the page offers to unblock the site instead.
  if (!info || !info.host || !/^https?:\/\//i.test(info.url) || info.list === 'user') throw new Error('nothing to continue to');
  if (info.list === 'https') {
    // No secure version: stop upgrading this host until the browser closes.
    await addSessionException(info.host);
    blocked.map.delete(tabId);
    blocked.save();
    expectNavigation(tabId, info.url);
    await chrome.tabs.update(tabId, { url: info.url });
    return;
  }
  const rules = await chrome.declarativeNetRequest.getSessionRules();
  const exists = rules.some((r) => r.action.type === 'allow' && (r.condition.requestDomains || []).includes(info.host));
  if (!exists) {
    if (rules.length >= MAX_EXCEPTIONS) throw new Error('too many exceptions');
    const id = rules.reduce((m, r) => Math.max(m, r.id), 0) + 1;
    await chrome.declarativeNetRequest.updateSessionRules({
      addRules: [{ id, priority: EXCEPTION_PRIORITY, action: { type: 'allow' },
        condition: { requestDomains: [info.host], resourceTypes: ALL_TYPES } }],
    });
  }
  blocked.map.delete(tabId);
  blocked.save();
  expectNavigation(tabId, info.url);
  await chrome.tabs.update(tabId, { url: info.url });
}

/** Blocked by the user's own list: take the site off the list and open the address. */
export async function unblockUserSite(tabId) {
  const info = await getBlockedInfo(tabId);
  if (!info || info.list !== 'user' || !/^https?:\/\//i.test(info.url)) throw new Error('nothing to unblock');
  // Every entry that covers this host (the rule matches subdomains too), not only its site.
  const host = info.host.toLowerCase();
  const keys = (await getUserBlocked()).filter((k) => host === k || host.endsWith('.' + k));
  if (!keys.length) throw new Error('nothing to unblock');
  for (const k of keys) await setUserBlocked(k, false);
  blocked.map.delete(tabId);
  blocked.save();
  expectNavigation(tabId, info.url);
  await chrome.tabs.update(tabId, { url: info.url });
}

export async function getExceptions() {
  const rules = await chrome.declarativeNetRequest.getSessionRules();
  return rules.filter((r) => r.action.type === 'allow' && r.priority === EXCEPTION_PRIORITY)
    .map((r) => ({ id: r.id, host: (r.condition.requestDomains || [])[0] || '' }));
}

export async function removeException(id) {
  await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [Number(id) | 0] });
}

export function installLists() {
  chrome.webRequest.onBeforeRedirect.addListener((d) => {
    if (d.tabId < 0 || typeof d.redirectUrl !== 'string' || !d.redirectUrl.startsWith(BLOCKED_PAGE)) return;
    const rec = { url: String(d.url).slice(0, 4096), list: listOf(d.redirectUrl), src: srcOf(d.redirectUrl), t: Date.now() };
    blocked.ready.then(() => {
      blocked.map.set(d.tabId, rec);
      blocked.save();
    });
  }, { urls: ['<all_urls>'], types: ['main_frame'] });

  chrome.tabs.onRemoved.addListener((tabId) => {
    blocked.ready.then(() => { if (blocked.map.delete(tabId)) blocked.save(); });
  });
}
