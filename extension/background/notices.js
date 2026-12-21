// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — on-page notices: when to show one, grouping, muting, and the user's choices.
 *
 * Rules (default "smart" mode):
 *   1. Only blocks that might have been wanted raise a notice: the user clicked a real control and
 *      something tried to open/go to another site. Certain tricks (no click, invisible layers,
 *      swapped links, tab-under, dangerous schemes) only bump the toolbar counter.
 *   2. One notice per tab; new blocks update it (count, latest destination) instead of stacking.
 *   3. Closing it silences the rest of that page; closing it on 3 page loads mutes the site.
 */
import {
  getNoticePrefs, noteDismissal, siteKeyOf, allowDestination, setPhishingTrusted, getAutoOverlay, setAutoOverlay,
} from './settings.js';
import { getEntry, recordBlocked } from './badge.js';
import { expectNavigation } from './nav-state.js';
import { sessionMap } from './session-map.js';
import { isPinSet } from './pin.js';

const { site, policy } = globalThis.__oakShared;
// Session-backed so a sleeping service worker does not forget a closed notice or reset the count.
// tabId -> { sites: { [destSite]: count }, total, dismissed }
const state = sessionMap('oakNotices');

function display(url) {
  try {
    const u = new URL(url);
    const path = u.pathname === '/' ? '' : u.pathname;
    const s = u.host + path + (u.search ? '?…' : '');
    return s.length > 60 ? s.slice(0, 59) + '…' : s;
  } catch (_) {
    return String(url).slice(0, 60);
  }
}

function reasonLabel(reason) {
  const key = 'reason_' + String(reason).replace(/[^a-z0-9]+/gi, '_');
  return chrome.i18n.getMessage(key) || chrome.i18n.getMessage('reason_other') || reason;
}

export function resetNotices(tabId) {
  // After `ready`, so a worker that just woke up cannot reload the previous page's state over it.
  state.ready.then(() => { if (state.map.delete(tabId)) state.save(); });
}

// Anti-malware blocks: always worth telling (unless notices are off), never grouped with popups,
// never muted by closing popup notices, and never "always allow".
const SAFETY_NOTICE = {
  clipboard: { title: 'noticeClipboardTitle', detail: 'noticeClipboardDetail' },
  protocol: { title: 'noticeProtocolTitle' },
  download: { title: 'noticeDownloadTitle', action: 'noticeDownloadAnyway' },
};

async function notifySafety(tabId, entry) {
  if (entry.kind === 'push') return; // counter only
  const { noticeMode } = await getNoticePrefs(siteKeyOf(''));
  if (noticeMode === 'none') return;
  if (entry.kind === 'scam') {
    // Fake tech-support page, or fake "verify you are human" steps to run a command.
    const variant = entry.reason === 'clickfix-lure' ? 'lure' : 'scam';
    chrome.tabs.sendMessage(tabId, { type: 'oak:scamWarning', id: entry.id, variant }, { frameId: 0 }).catch(() => {});
    return;
  }
  const cfg = SAFETY_NOTICE[entry.kind];
  if (!cfg) return;
  const canAllow = entry.kind === 'download' && site.isWebUrl(entry.url);
  const notice = {
    id: entry.id,
    kind: entry.kind,
    title: chrome.i18n.getMessage(cfg.title),
    url: entry.url,
    display: entry.file || (entry.kind === 'protocol' ? String(entry.url).slice(0, 60) : display(entry.url)),
    reasonLabel: cfg.detail ? chrome.i18n.getMessage(cfg.detail) : reasonLabel(entry.reason),
    count: 1,
    others: 0,
    canAllow,
    allowAlways: false,
    actionLabel: cfg.action ? chrome.i18n.getMessage(cfg.action) : '',
    danger: true,
  };
  chrome.tabs.sendMessage(tabId, { type: 'oak:notice', notice }, { frameId: 0 }).catch(() => {});
}

// ---- automatic overlay removal (content/unblock.js) ---------------------------------------------
// The automatic-removal entries in the user's list that cover this page (a site's subdomains too).
async function autoOverlayKeysFor(url) {
  const host = site.isWebUrl(url) ? site.hostOf(url).toLowerCase() : '';
  if (!host) return [];
  return (await getAutoOverlay()).filter((k) => host === k || host.endsWith('.' + k));
}

/** unblock.js took a layer away on a site with automatic removal: log it and offer "Show it". */
export async function onOverlayHidden(tab, token) {
  const url = tab.url || '';
  if (!(await autoOverlayKeysFor(url)).length) return; // only where the user turned it on
  const entry = await recordBlocked(tab.id, { url, reason: 'overlay-hidden', src: 'browser', kind: 'overlay', token });
  const siteKey = siteKeyOf(url);
  const { noticeMode } = await getNoticePrefs(siteKey);
  if (noticeMode === 'none') return; // logged and counted only
  const notice = {
    id: entry.id,
    kind: 'overlay',
    title: chrome.i18n.getMessage('noticeOverlayTitle'),
    url,
    display: display(url),
    reasonLabel: chrome.i18n.getMessage('noticeOverlayDetail'),
    count: 1,
    others: 0,
    canAllow: true,
    actionLabel: chrome.i18n.getMessage('noticeOverlayShow'),
    // Turning the option off for the site is a permanent change: with a PIN, settings page only.
    allowAlways: !(await isPinSet()),
    alwaysLabel: chrome.i18n.getMessage('noticeOverlayAllowSite'),
    alwaysTitle: chrome.i18n.getMessage('noticeOverlayAllowSiteTitle', [siteKey || site.hostOf(url)]),
  };
  chrome.tabs.sendMessage(tab.id, { type: 'oak:notice', notice }, { frameId: 0 }).catch(() => {});
}

// "Show it": that layer comes back. "Allow on this site": automatic removal off for the site, and
// every layer it took away on this page comes back. Closing the notice changes nothing.
async function overlayAction(tabId, tab, action, entry) {
  if (action === 'once') {
    chrome.tabs.sendMessage(tabId, { type: 'oak:overlayShow', token: entry.token }, { frameId: 0 }).catch(() => {});
  } else if (action === 'always' && !(await isPinSet())) {
    for (const k of await autoOverlayKeysFor(tab.url || '')) await setAutoOverlay(k, false);
    chrome.tabs.sendMessage(tabId, { type: 'oak:overlayShow', token: entry.token, stop: true }, { frameId: 0 }).catch(() => {});
  }
}

/** Decide whether a block deserves a notice, and show/update it in the tab's top frame. */
export async function notifyBlock(tabId, sourceUrl, entry, click, clickNow = Date.now()) {
  if (!entry) return;
  if (policy.SAFETY_KINDS[entry.reason]) { await notifySafety(tabId, entry); return; }
  // A click on an invisible layer launched this: have the page's frames remove that trap layer.
  if (entry.reason === 'invisible-overlay') {
    chrome.tabs.sendMessage(tabId, { type: 'oak:neutralizeOverlay' }).catch(() => {});
  }
  const siteKey = siteKeyOf(sourceUrl);
  if (!siteKey) return;
  // clickNow: when the decision was effectively made (a popup judged later, e.g. when it redirects).
  const ask = policy.isAskWorthy(entry.reason, click, clickNow);
  // Ask mode: the user chose to be asked about every window their clicks open, so the question is
  // always shown (closing it means "no" for that one link and never mutes the site) and not grouped.
  const askMode = entry.reason === 'ask-popup' && ask;
  const [{ noticeMode, muted }] = await Promise.all([getNoticePrefs(siteKey), state.ready]);
  if (noticeMode === 'none' || (muted && !askMode)) return;
  if (noticeMode === 'smart' && !ask) return;

  // Read-modify-write with no await in between: blocks arriving together must add up.
  const g = state.map.get(tabId) || { sites: {}, total: 0, dismissed: false };
  if (g.dismissed && !askMode) return;
  const destSite = site.siteOf(entry.url) || '';
  if (!askMode) {
    g.sites[destSite] = (g.sites[destSite] || 0) + 1;
    g.total += 1;
    state.map.set(tabId, g);
    state.save();
  }

  const canAllow = site.isWebUrl(entry.url) && !['tab-under', 'unsafe-scheme'].includes(entry.reason);
  const notice = {
    id: entry.id,
    kind: entry.kind,
    title: chrome.i18n.getMessage(entry.kind === 'redirect' ? 'noticeRedirectTitle' : 'noticePopupTitle'),
    actionLabel: chrome.i18n.getMessage(entry.kind === 'redirect' ? 'noticeContinue' : 'noticeAllowOnce'),
    // With a PIN, permanent choices are made in the settings, never from a notice inside a page.
    allowAlways: !(await isPinSet()),
    url: entry.url,
    display: display(entry.url),
    reasonLabel: reasonLabel(entry.reason),
    count: askMode ? 1 : g.total,
    others: askMode ? 0 : Math.max(0, Object.keys(g.sites).length - 1),
    canAllow,
    site: siteKey,
    destSite,
  };
  chrome.tabs.sendMessage(tabId, { type: 'oak:notice', notice }, { frameId: 0 }).catch(() => {});
}

/** Open what was blocked: popups in a new tab next to the page, redirects in the same tab,
 * downloads downloaded again (marked as OakShield's, so they are not checked a second time). */
export async function openBlocked(tabId, entry) {
  if (!entry || !site.isWebUrl(entry.url)) throw new Error('nothing to open');
  if (!['popup', 'redirect', 'download'].includes(entry.kind || 'popup')) throw new Error('nothing to open');
  if (entry.kind === 'download') {
    await chrome.downloads.download({ url: entry.url });
    return;
  }
  const tab = await chrome.tabs.get(tabId);
  if (entry.kind === 'redirect') {
    expectNavigation(tabId, entry.url);
    await chrome.tabs.update(tabId, { url: entry.url });
  } else {
    await chrome.tabs.create({ url: entry.url, index: tab.index + 1, openerTabId: tabId, active: true });
  }
}

/** A choice made on the notice (trusted click, top frame of `tabId`). */
export async function handleNoticeAction(tabId, action, id) {
  const entry = await getEntry(tabId, String(id || ''));
  if (!entry) return;
  const tab = await chrome.tabs.get(tabId);
  const siteKey = siteKeyOf(tab.url || '');

  if (entry.kind === 'overlay') { await overlayAction(tabId, tab, action, entry); return; }
  if (action === 'trust') {
    // "I trust this site" on a look-alike warning: remembered for the site (settings page undoes it).
    if (await isPinSet()) return; // a permanent change: settings page only (behind the PIN)
    if ((entry.reason === 'lookalike-domain' || entry.reason === 'cloned-login') && siteKey) await setPhishingTrusted(siteKey, true);
    return;
  }
  if (action === 'leave') {
    // Fake tech-support page / fake verification steps / look-alike site: take the tab somewhere safe.
    if (!['tech-scam', 'clickfix-lure', 'lookalike-domain', 'cloned-login'].includes(entry.reason)) return;
    await chrome.tabs.update(tabId, { url: 'chrome://newtab/' }).catch(() => chrome.tabs.update(tabId, { url: 'about:blank' }));
    return;
  }
  if (policy.SAFETY_KINDS[entry.reason]) {
    if (action === 'once' && entry.kind === 'download') await openBlocked(tabId, entry);
    return; // closing a safety notice never mutes the site; there is no "always" for these
  }
  if (action === 'dismiss') {
    if (entry.reason === 'ask-popup') return; // "no" to this one link only
    await state.ready;
    const g = state.map.get(tabId) || { sites: {}, total: 0, dismissed: false };
    if (!g.dismissed) {
      state.map.set(tabId, { ...g, dismissed: true });
      state.save();
      await noteDismissal(siteKey);
    }
    return;
  }
  if (action === 'always') {
    const destKey = site.siteOf(entry.url);
    if (siteKey && destKey && !(await isPinSet())) await allowDestination(siteKey, destKey);
    await openBlocked(tabId, entry);
    return;
  }
  if (action === 'once') await openBlocked(tabId, entry);
}
