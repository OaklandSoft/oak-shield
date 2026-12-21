// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — background tab guard (the layer page scripts cannot reach).
 *
 * Every tab/window opened *by a web page* is reported by webNavigation.onCreatedNavigationTarget
 * with the tab that opened it. Tabs the user opens from the browser UI (new tab, bookmarks,
 * address bar) are never reported there and are never touched.
 *
 * Handles: popups and pop-unders that slipped past the main-world guard, popups that start as
 * about:blank and are pointed at an ad later, and tab-under (the page opens itself in a new tab
 * and sends the original tab to an ad).
 */
import { modeForUrl, isAllowedDestination } from './settings.js';
import { recordBlocked, resetTab, forgetTab, refreshTabIcon } from './badge.js';
import { sessionMap } from './session-map.js';
import { notifyBlock, resetNotices } from './notices.js';
import { consumeExpected, isExpected, forgetExpected } from './nav-state.js';
import { forgetPhishingTab } from './phishing.js';
import { isBrowserProtectedPage } from './protected-pages.js';

const { site, policy } = globalThis.__oakShared;

const TAB_UNDER_WINDOW_MS = 3000;
const BLANK_TIMEOUT_MS = 5000;
const LATE_CLICK_WAIT_MS = 250;
const CLICK_KINDS = new Set(['click', 'auxclick', 'contextmenu']);
// Navigations the user started from the browser itself.
const USER_TRANSITIONS = new Set(['typed', 'auto_bookmark', 'generated', 'start_page', 'reload',
  'keyword', 'keyword_generated', 'auto_toplevel']);

const clicks = new Map();        // tabId -> { click, context }
const pendingBlank = new Map();  // popup tabId -> { sourceTabId, sourceUrl, mode, created, click, context }
const recentPopup = new Map();   // source tabId -> { t, tabId }
const navStart = new Map();      // tabId -> first URL of the current top-frame navigation
// Same-site popups allowed without link intent, watched for a jump to another site:
// popup tabId -> { sourceTabId, sourceUrl, created, click }
const watched = new Map();
const POPUP_WATCH_MS = 8000;
// What a brand-new popup did while we were still deciding about it (a worker waking from sleep can
// take long enough for the popup to load and jump elsewhere first). Replayed once the decision is in.
const early = new Map(); // popup tabId -> [{ type: 'before' | 'committed', d }]
const reverting = new Map();     // tabId -> time we started sending it back after a tab-under
const REVERT_GRACE_MS = 10000;
const isReverting = (tabId) => {
  const t = reverting.get(tabId);
  if (t && Date.now() - t < REVERT_GRACE_MS) return true;
  reverting.delete(tabId);
  return false;
};
// The last page each tab was sent back to. A page that repeats the trick by itself as soon as it
// loads again would otherwise be sent back, reload and repeat it in an endless loop: within
// REVERT_REPEAT_MS the same page is sent back only once, unless the user clicked in it since.
const lastRevert = new Map();    // tabId -> { url, t }
const REVERT_REPEAT_MS = 10000;
const urls = sessionMap('oakTabUrls'); // tabId -> last committed top-frame URL
const commits = sessionMap('oakTabCommits'); // tabId -> browser time of that commit (webNavigation timeStamp)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function str(v, max = 2048) {
  return typeof v === 'string' ? v.slice(0, max) : '';
}

// Click records come from our own isolated content script; still validate shape and size.
/** A real click in a tab; `pageUrl` is the tab's top page then (so a click is not credited to the next page). */
export function noteClick(tabId, raw, pageUrl = '') {
  if (!raw || typeof raw !== 'object' || !CLICK_KINDS.has(raw.kind)) return;
  const click = {
    kind: raw.kind,
    t: Date.now(), // background receive time (independent of the page's clock)
    href: str(raw.href),
    hrefAtClick: str(raw.hrefAtClick),
    interactive: raw.interactive === true,
    overlay: raw.overlay === true,
    button: Number(raw.button) | 0,
    mod: raw.mod === true,
    site: site.siteOf(String(pageUrl || '')) || '', // registrable domain of the page clicked on
  };
  if (click.kind === 'contextmenu') {
    // The selected text or the image, for the browser's own "Search the web" (see policy.isContextSearch).
    click.selection = str(raw.selection, policy.SELECTION_MAX);
    click.image = raw.image === true;
  }
  const cur = clicks.get(tabId) || {};
  if (click.kind === 'contextmenu') cur.context = click;
  else cur.click = click;
  clicks.set(tabId, cur);
}

export function getClick(tabId) {
  return (clicks.get(tabId) || {}).click || null;
}

export function getContextClick(tabId) {
  return (clicks.get(tabId) || {}).context || null;
}

async function tabUrl(tabId) {
  await urls.ready;
  const known = urls.map.get(tabId);
  if (known) return known;
  try {
    const t = await chrome.tabs.get(tabId);
    return t.url || t.pendingUrl || '';
  } catch (_) {
    return '';
  }
}

function evaluate({ mode, sourceUrl, targetUrl, now, click, context }) {
  let v = policy.decidePopup({ mode, sourceUrl, targetUrl, click, now });
  if (v.verdict === 'block' && context) {
    const v2 = policy.decidePopup({ mode, sourceUrl, targetUrl, click: context, now });
    if (v2.verdict === 'allow') v = v2;
  }
  return v;
}

async function closeTab(tabId) {
  try { await chrome.tabs.remove(tabId); } catch (_) { /* already gone */ }
}

// Record a block, then let the notice rules decide whether the user should hear about it.
async function blocked(tabId, sourceUrl, { url, reason, kind }, click, clickNow) {
  const entry = await recordBlocked(tabId, { url, reason, src: 'browser', kind });
  await notifyBlock(tabId, sourceUrl, entry, click, clickNow);
}

function watchIfSameSite(popupTabId, v, sourceTabId, sourceUrl, created, click) {
  if (v.verdict === 'allow' && v.reason === 'same-site') {
    watched.set(popupTabId, { sourceTabId, sourceUrl, created, click });
  }
}

// "/go?id=…" trick: a same-site popup (opened by a script, not by a link to it) that then jumps to
// another site by itself. Sign-in / payment destinations and the user's allowed ones are left alone.
async function onWatchedCommitted(d) {
  const w = watched.get(d.tabId);
  if (!w) return;
  if (Date.now() - w.created > POPUP_WATCH_MS) { watched.delete(d.tabId); return; }
  const url = d.url || '';
  if (!site.isWebUrl(url) || site.sameSite(url, w.sourceUrl)) return; // still on the site: keep watching
  watched.delete(d.tabId);
  const qualifiers = d.transitionQualifiers || [];
  if (USER_TRANSITIONS.has(d.transitionType) || qualifiers.includes('from_address_bar')) return;
  const own = getClick(d.tabId);
  if (own && own.t > w.created) return; // the user clicked inside the popup: their navigation
  if (policy.isTrustedDestination(url) || await isAllowedDestination(w.sourceUrl, url)) return;
  if ((await modeForUrl(w.sourceUrl)) === 'off') return;
  await closeTab(d.tabId);
  await blocked(w.sourceTabId, w.sourceUrl, { url, reason: 'popup-redirect', kind: 'popup' }, w.click, w.created);
}

/*
 * Edge's new tab page and the extension stores do not let any extension script them, so OakShield
 * never sees a click there and every tab they open would look "opened without a click". Such a tab
 * is let through only when all of this holds, so that a web page cannot borrow the exemption:
 *   - it was opened by the top frame of the tab (not by a frame inside it);
 *   - that tab's last committed page, from before the new tab was created (browser timestamps, so
 *     a page that opens a tab and at once navigates itself to a store does not count), is one of
 *     protected-pages.js;
 *   - the browser refuses to let OakShield script that tab;
 *   - and the tab committed nothing new while this was checked.
 */
async function openedByProtectedPage(d) {
  if (d.sourceFrameId !== 0) return false;
  await Promise.all([urls.ready, commits.ready]);
  const url = urls.map.get(d.sourceTabId);
  const committed = commits.map.get(d.sourceTabId);
  if (!isBrowserProtectedPage(url) || !Number.isFinite(committed) || !(committed < d.timeStamp)) return false;
  try {
    await chrome.scripting.executeScript({ target: { tabId: d.sourceTabId, frameIds: [0] }, func: () => true });
    return false; // OakShield can script it after all: judge it like any page
  } catch (_) { /* the browser does not let extensions in: OakShield cannot see clicks there */ }
  return urls.map.get(d.sourceTabId) === url && commits.map.get(d.sourceTabId) === committed;
}

async function onNewTarget(d) {
  const created = Date.now();
  const { sourceTabId, tabId } = d;
  const targetUrl = d.url || '';
  const sourceUrl = await tabUrl(sourceTabId);
  const mode = await modeForUrl(sourceUrl);
  if (mode === 'off') return;

  const ctx = () => ({ mode, sourceUrl, targetUrl, now: created, ...(clicks.get(sourceTabId) || {}) });
  let v = evaluate(ctx());
  if (v.verdict === 'block' && v.reason === 'no-user-gesture') {
    // The click message and the new-tab event travel separately; give the click a moment.
    await sleep(LATE_CLICK_WAIT_MS);
    v = evaluate(ctx());
  }
  // Only "no click seen" is excused, never a dangerous scheme or a swapped link.
  if ((v.verdict === 'defer' || (v.verdict === 'block' && v.reason === 'no-user-gesture')) &&
      await openedByProtectedPage(d)) return;

  if (v.verdict === 'defer') {
    const c = clicks.get(sourceTabId) || {};
    pendingBlank.set(tabId, { sourceTabId, sourceUrl, mode, created, click: c.click, context: c.context });
    setTimeout(() => resolveBlankTimeout(tabId), BLANK_TIMEOUT_MS);
    recentPopup.set(sourceTabId, { t: created, tabId });
    for (const e of early.get(tabId) || []) await onPendingNavigation(tabId, e.d.url);
    return;
  }
  if (v.verdict === 'block' && !(await isAllowedDestination(sourceUrl, targetUrl))) {
    await closeTab(tabId);
    await blocked(sourceTabId, sourceUrl, { url: targetUrl, reason: v.reason, kind: 'popup' }, getClick(sourceTabId));
    return;
  }
  watchIfSameSite(tabId, v, sourceTabId, sourceUrl, created, getClick(sourceTabId));
  recentPopup.set(sourceTabId, { t: created, tabId });
  for (const e of early.get(tabId) || []) if (e.type === 'committed') await onWatchedCommitted(e.d);
}

// An about:blank popup is being pointed somewhere: judge the real destination.
async function onPendingNavigation(tabId, url) {
  const p = pendingBlank.get(tabId);
  if (!p || !/^(https?|blob|data|javascript):/i.test(url)) return;
  pendingBlank.delete(tabId);
  const v = evaluate({ mode: p.mode, sourceUrl: p.sourceUrl, targetUrl: url, now: p.created, click: p.click, context: p.context });
  if (v.verdict === 'block' && !(await isAllowedDestination(p.sourceUrl, url))) {
    await closeTab(tabId);
    await blocked(p.sourceTabId, p.sourceUrl, { url, reason: v.reason, kind: 'popup' }, p.click);
    return;
  }
  watchIfSameSite(tabId, v, p.sourceTabId, p.sourceUrl, p.created, p.click);
}

async function resolveBlankTimeout(tabId) {
  const p = pendingBlank.get(tabId);
  if (!p) return;
  pendingBlank.delete(tabId);
  const v = policy.decideBlankPopup({ mode: p.mode, click: p.click, now: p.created });
  if (v.verdict === 'block') {
    await closeTab(tabId);
    await blocked(p.sourceTabId, p.sourceUrl, { url: 'about:blank', reason: v.reason, kind: 'popup' }, p.click);
  }
}

function matchesClick(url, startUrl, click) {
  if (!click) return false;
  for (const h of [click.href, click.hrefAtClick]) {
    if (h && (policy.urlMatches(url, h) || (startUrl && policy.urlMatches(startUrl, h)))) return true;
  }
  return false;
}

function leavesSite(url, prev) {
  return !!prev && site.isWebUrl(prev) && site.isWebUrl(url) && !site.sameSite(url, prev);
}

function looksLikeTabUnder(tabId, url, prev, startUrl) {
  const rp = recentPopup.get(tabId);
  return !!rp && Date.now() - rp.t < TAB_UNDER_WINDOW_MS && leavesSite(url, prev) &&
    !matchesClick(url, startUrl, getClick(tabId));
}

// Backstop for same-tab hijacks: a click on an invisible layer sends the tab to another site.
// (The page-level guard catches the wider set; this covers pages where it could not run.)
// The clicked link's href is not an excuse here: the user never saw an invisible link.
function looksLikeOverlayHijack(tabId, url, prev) {
  const c = getClick(tabId);
  return !!c && c.overlay && c.kind !== 'contextmenu' && policy.isFresh(c, Date.now()) && leavesSite(url, prev);
}

async function revertNavigation(tabId, url, prev, reason) {
  const mode = await modeForUrl(prev);
  if (mode === 'off') return false;
  if (await isAllowedDestination(prev, url)) return false;
  const now = Date.now();
  const last = lastRevert.get(tabId);
  const clickedSince = (getClick(tabId)?.t ?? -Infinity) > last?.t;
  if (last && now - last.t < REVERT_REPEAT_MS && policy.urlMatches(prev, last.url) && !clickedSince) return false;
  lastRevert.set(tabId, { url: prev, t: now });
  recentPopup.delete(tabId);
  reverting.set(tabId, now);
  try {
    // Starting a new navigation cancels the unwanted one (before it loads, when caught early).
    await chrome.tabs.update(tabId, { url: prev });
  } catch (_) {
    reverting.delete(tabId);
    return false;
  }
  await blocked(tabId, prev, { url, reason, kind: 'redirect' }, getClick(tabId));
  return true;
}

function suspiciousReason(tabId, url, prev, startUrl) {
  if (looksLikeTabUnder(tabId, url, prev, startUrl)) return 'tab-under';
  if (looksLikeOverlayHijack(tabId, url, prev)) return 'invisible-overlay';
  return null;
}

// Early path: judged before the new page loads.
async function onTopBeforeNavigate(d) {
  if (isReverting(d.tabId)) return;
  if (isExpected(d.tabId, d.url)) return; // OakShield itself started this navigation
  await urls.ready;
  const prev = urls.map.get(d.tabId);
  const reason = suspiciousReason(d.tabId, d.url, prev, d.url);
  if (reason) await revertNavigation(d.tabId, d.url, prev, reason);
}

async function onTopCommitted(d) {
  const { tabId, url } = d;
  const qualifiers = d.transitionQualifiers || [];
  await urls.ready;
  const prev = urls.map.get(tabId);

  if (isReverting(tabId)) {
    // Either our own revert landing, or the cancelled navigation: keep the original URL.
    if (prev && policy.urlMatches(url, prev)) reverting.delete(tabId);
    return;
  }

  // Late path (e.g. the worker was asleep at onBeforeNavigate): same tests, with transition info.
  if (!consumeExpected(tabId, url) && !USER_TRANSITIONS.has(d.transitionType) &&
      !qualifiers.includes('forward_back') && !qualifiers.includes('from_address_bar')) {
    const reason = suspiciousReason(tabId, url, prev, navStart.get(tabId));
    if (reason && await revertNavigation(tabId, url, prev, reason)) return;
  }

  urls.map.set(tabId, url);
  urls.save();
  commits.map.set(tabId, d.timeStamp);
  commits.save();
  await resetTab(tabId);
  resetNotices(tabId);
  refreshTabIcon(tabId, url);
}
export function installTabGuard() {
  chrome.webNavigation.onCreatedNavigationTarget.addListener((d) => {
    early.set(d.tabId, []);
    onNewTarget(d)
      .catch((e) => console.error('OakShield tab guard:', e))
      .finally(() => early.delete(d.tabId));
  });

  chrome.webNavigation.onBeforeNavigate.addListener((d) => {
    if (d.frameId !== 0) return;
    if (early.has(d.tabId)) early.get(d.tabId).push({ type: 'before', d });
    navStart.set(d.tabId, d.url);
    if (pendingBlank.has(d.tabId)) onPendingNavigation(d.tabId, d.url).catch(() => {});
    onTopBeforeNavigate(d).catch(() => {});
  });

  chrome.webNavigation.onCommitted.addListener((d) => {
    if (d.frameId !== 0) return;
    if (early.has(d.tabId)) early.get(d.tabId).push({ type: 'committed', d });
    if (pendingBlank.has(d.tabId)) onPendingNavigation(d.tabId, d.url).catch(() => {});
    if (watched.has(d.tabId)) onWatchedCommitted(d).catch((e) => console.error('OakShield tab guard:', e));
    onTopCommitted(d).catch((e) => console.error('OakShield tab guard:', e));
  });

  chrome.tabs.onRemoved.addListener((tabId) => {
    clicks.delete(tabId);
    pendingBlank.delete(tabId);
    recentPopup.delete(tabId);
    navStart.delete(tabId);
    watched.delete(tabId);
    reverting.delete(tabId);
    lastRevert.delete(tabId);
    forgetExpected(tabId);
    forgetPhishingTab(tabId);
    resetNotices(tabId);
    if (urls.map.delete(tabId)) urls.save();
    if (commits.map.delete(tabId)) commits.save();
    forgetTab(tabId);
  });

  chrome.tabs.onReplaced.addListener((added, removed) => {
    const u = urls.map.get(removed);
    if (u) { urls.map.set(added, u); urls.map.delete(removed); urls.save(); }
    const c = clicks.get(removed);
    if (c) { clicks.set(added, c); clicks.delete(removed); }
  });
}
