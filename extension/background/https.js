// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — HTTPS upgrade (phase 6). One declarativeNetRequest session rule turns http:// page
 * loads (top frame only) into https://. Local and private names (localhost, *.local, *.lan,
 * single-label hosts, IP addresses) are never upgraded, nor the sites in the user's exceptions.
 *
 * If the https:// load then fails (the site has no secure version), the tab goes to OakShield's
 * warning page, which offers "Continue over HTTP": that adds a session exception (until the browser
 * closes) and opens the http:// address. Permanent exceptions are edited in the settings page.
 *
 * Why a session rule: it is rebuilt at every browser start from the settings, so session
 * exceptions disappear with the browser without any clean-up code.
 */
import { getToggles, getSiteSet, setInSiteSet } from './settings.js';
import { sessionMap } from './session-map.js';
import { HTTPS_RULE_ID, LOCAL_SUFFIXES, buildUpgradeRule } from './https-rule.js';

const SESSION_KEY = 'oakHttpsSession';
const MAX_SESSION = 500;
const FALLBACK_WINDOW_MS = 60000;
// Failures where plain http:// would fail as well, or that were not failures at all.
const NO_FALLBACK = new Set(['net::ERR_ABORTED', 'net::ERR_NAME_NOT_RESOLVED', 'net::ERR_INTERNET_DISCONNECTED',
  'net::ERR_BLOCKED_BY_CLIENT', 'net::ERR_BLOCKED_BY_ADMINISTRATOR', 'net::ERR_BLOCKED_BY_RESPONSE',
  'net::ERR_NETWORK_CHANGED', 'net::ERR_NETWORK_ACCESS_DENIED', 'net::ERR_PROXY_CONNECTION_FAILED']);

const upgrades = sessionMap('oakHttpsUpgrades'); // tabId -> { http, https, t }

export const getHttpsExceptions = () => getSiteSet('httpsExceptions');
export const setHttpsException = (key, on) => setInSiteSet('httpsExceptions', key, on);

async function sessionExceptions() {
  const r = await chrome.storage.session.get(SESSION_KEY);
  return Array.isArray(r[SESSION_KEY]) ? r[SESSION_KEY].filter((h) => typeof h === 'string') : [];
}

export async function getHttpsState() {
  return { permanent: await getHttpsExceptions(), session: await sessionExceptions() };
}

let chain = Promise.resolve();
export function syncHttps() {
  chain = chain.then(doSync, doSync);
  return chain;
}

async function doSync() {
  const on = (await getToggles()).httpsUpgrade;
  const exceptions = on ? [...(await getHttpsExceptions()), ...(await sessionExceptions())] : [];
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [HTTPS_RULE_ID],
    addRules: on ? [buildUpgradeRule(exceptions)] : [],
  });
}

async function isExcepted(host) {
  const all = [...LOCAL_SUFFIXES, ...(await getHttpsExceptions()), ...(await sessionExceptions())];
  return all.some((d) => host === d || host.endsWith('.' + d));
}

/** "Continue over HTTP" from the warning page: exception for this host until the browser closes. */
export async function addSessionException(host) {
  const list = await sessionExceptions();
  if (!list.includes(host)) {
    if (list.length >= MAX_SESSION) list.shift();
    list.push(host);
    await chrome.storage.session.set({ [SESSION_KEY]: list });
  }
  await syncHttps();
}

export async function removeSessionException(host) {
  const list = (await sessionExceptions()).filter((h) => h !== String(host));
  await chrome.storage.session.set({ [SESSION_KEY]: list });
  await syncHttps();
}

function sameTarget(a, b) {
  try {
    const x = new URL(a);
    const y = new URL(b);
    return x.host === y.host && x.pathname === y.pathname && x.search === y.search;
  } catch (_) {
    return false;
  }
}

/**
 * @param onFallback (tabId, httpUrl) => shows the warning page for that address.
 */
export function installHttps(onFallback) {
  // Observe-only: remember which top-frame loads were upgraded (DNR or HSTS: both are internal
  // redirects to the same address over https).
  chrome.webRequest.onBeforeRedirect.addListener((d) => {
    if (d.tabId < 0 || typeof d.redirectUrl !== 'string') return;
    if (!/^http:\/\//i.test(d.url) || !/^https:\/\//i.test(d.redirectUrl) || !sameTarget(d.url, d.redirectUrl)) return;
    const rec = { http: String(d.url).slice(0, 4096), https: String(d.redirectUrl).slice(0, 4096), t: Date.now() };
    upgrades.ready.then(() => { upgrades.map.set(d.tabId, rec); upgrades.save(); });
  }, { urls: ['http://*/*'], types: ['main_frame'] });

  chrome.webNavigation.onErrorOccurred.addListener(async (d) => {
    if (d.frameId !== 0 || NO_FALLBACK.has(d.error) || !/^https:\/\//i.test(d.url)) return;
    await upgrades.ready;
    const rec = upgrades.map.get(d.tabId);
    if (!rec || Date.now() - rec.t > FALLBACK_WINDOW_MS || !sameTarget(rec.https, d.url)) return;
    upgrades.map.delete(d.tabId);
    upgrades.save();
    if (!(await getToggles()).httpsUpgrade) return;
    let host = '';
    try { host = new URL(rec.http).hostname; } catch (_) { return; }
    if (await isExcepted(host)) return; // already chosen: let the browser show its own error
    onFallback(d.tabId, rec.http);
  });

  chrome.tabs.onRemoved.addListener((tabId) => {
    upgrades.ready.then(() => { if (upgrades.map.delete(tabId)) upgrades.save(); });
  });
}
