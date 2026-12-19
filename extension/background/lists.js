// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — network block lists: the rulesets bundled with the extension (built by
 * scripts/build-lists.mjs) or, once downloaded, the daily lists (list-update.js) as dynamic rules.
 * Requests to listed domains never leave the browser: pages and frames are redirected to
 * OakShield's warning page, other requests fail.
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
import { buildListRules } from './list-format.js';
import { loadList, bundledLists, newerThanBundled } from './list-store.js';

export const BLOCKED_PAGE = chrome.runtime.getURL('blocked/blocked.html');
export const RULESET_TOGGLES = Object.freeze({ malware: 'listMalware', ads: 'listAds' });
const RECORD_TTL_MS = 15 * 60 * 1000;
const EXCEPTION_PRIORITY = 100;
const MAX_EXCEPTIONS = 500;
/** @type {`${chrome.declarativeNetRequest.ResourceType}`[]} */
const ALL_TYPES = ['main_frame', 'sub_frame', 'script', 'xmlhttprequest', 'image', 'media', 'object', 'websocket',
  'stylesheet', 'font', 'ping', 'other'];

const blocked = sessionMap('oakListBlocks'); // tabId -> { url, list, src, t }

// Dynamic rule ids of the downloaded lists (list-update.js); id 1 is the user's own list.
const LIST_RULE_BASE = Object.freeze({ malware: 1000, ads: 3000 });
const MAX_LIST_RULES = 1000;
const listRuleIds = (id) => Array.from({ length: MAX_LIST_RULES }, (_, i) => LIST_RULE_BASE[id] + i);

let chain = Promise.resolve();
// Serialised: rapid toggling must not interleave enable/disable calls.
export function syncRulesets() {
  chain = chain.then(doSync, doSync);
  return chain;
}

/**
 * Each list that is switched on uses either the downloaded rules (dynamic, when a list at least as
 * recent as the bundled one has been downloaded) or the bundled ruleset, never both. The rules
 * that take over are put in place before the others go, so a list is never missing for a moment.
 * `listRules` in storage records which downloaded version each list's dynamic rules hold.
 */
async function doSync() {
  const toggles = await getToggles();
  const [{ listUpdate, listRules }, bundled] = /** @type {[Record<string, any>, any]} */ (await Promise.all([chrome.storage.local.get(['listUpdate', 'listRules']), bundledLists()]));
  const active = { ...(listRules && typeof listRules === 'object' ? listRules : {}) };
  const enable = [];
  const disable = [];
  const drop = [];
  for (const [id, key] of Object.entries(RULESET_TOGGLES)) {
    const dl = listUpdate && listUpdate.lists && listUpdate.lists[id];
    let dynamic = false;
    if (toggles[key] && newerThanBundled(dl, bundled)) {
      try {
        dynamic = await ensureDynamic(id, dl.version, active);
      } catch (e) {
        console.error('OakShield: downloaded list not applied, using the bundled one', e);
      }
    }
    (toggles[key] && !dynamic ? enable : disable).push(id);
    if (!dynamic && active[id]) drop.push(id);
  }
  await chrome.declarativeNetRequest.updateEnabledRulesets({ enableRulesetIds: enable, disableRulesetIds: disable });
  if (drop.length) {
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: drop.flatMap(listRuleIds) });
    for (const id of drop) delete active[id];
  }
  if (JSON.stringify(active) !== JSON.stringify(listRules || {})) await chrome.storage.local.set({ listRules: active });
}

async function ensureDynamic(id, version, active) {
  if (active[id] && active[id].version === version) {
    const [rule] = await chrome.declarativeNetRequest.getDynamicRules({ ruleIds: [LIST_RULE_BASE[id]] });
    if (rule) return true; // already in place
  }
  const loaded = await loadList(id, version);
  if (!loaded) return false;
  const rules = buildListRules(loaded.map, loaded.order, id, LIST_RULE_BASE[id]);
  if (!rules.length || rules.length > MAX_LIST_RULES) return false;
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: listRuleIds(id), addRules: rules });
  active[id] = { version, rules: rules.length };
  return true;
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
