// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — settings stored in chrome.storage.local (never synced, never sent anywhere).
import {
  MODES, NOTICE_MODES, DOWNLOAD_ASK, MAX_SITE_ENTRIES, MAX_ALLOWED_PER_SITE, TOGGLE_DEFAULTS, SETTINGS_KEYS, RESET_KEYS,
  isValidSiteKey, sanitizeBackup, sanitizeToggles, buildBackup,
} from './schema.js';

export { MODES, NOTICE_MODES, isValidSiteKey };
const { site } = globalThis.__oakShared;
const DEFAULTS = Object.freeze({ defaultMode: 'smart', siteModes: {} });

let cache = null;
// Bumped on every change: a read that started before a change must not cache the old values.
let gen = 0;
let prefGen = 0;
function invalidate() { cache = null; gen++; }
function invalidatePrefs() { prefCache = null; prefGen++; }
let toggleCache = null;
let toggleGen = 0;
function invalidateToggles() { toggleCache = null; toggleGen++; }

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.siteModes || changes.defaultMode)) invalidate();
  if (area === 'local' && (changes.noticeMode || changes.noticeMuted || changes.allowedDestinations)) invalidatePrefs();
  if (area === 'local' && (changes.toggles || changes.pushAllowed)) invalidateToggles();
});

// Only valid entries are used, even if storage was edited by hand: an invalid site name would make
// the browser refuse every content-script registration.
function validSiteModes(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, m] of Object.entries(raw)) if (isValidSiteKey(k) && MODES.includes(m)) out[k] = m;
  return out;
}

export async function getSettings() {
  if (cache) return cache;
  const g = gen;
  const s = /** @type {Record<string, any>} */ (await chrome.storage.local.get(['defaultMode', 'siteModes'])); // checked below
  const value = {
    defaultMode: MODES.includes(s.defaultMode) && s.defaultMode !== 'off' ? s.defaultMode : DEFAULTS.defaultMode,
    siteModes: validSiteModes(s.siteModes),
  };
  if (g === gen) cache = value;
  return value;
}

export function siteKeyOf(url) {
  return site.isWebUrl(url) ? site.siteOf(url) : '';
}

export async function modeForUrl(url) {
  const key = siteKeyOf(url);
  const s = await getSettings();
  if (!key) return s.defaultMode;
  const m = s.siteModes[key];
  return MODES.includes(m) ? m : s.defaultMode;
}

export async function setSiteMode(key, mode) {
  if (!isValidSiteKey(key)) throw new Error('invalid site');
  if (!MODES.includes(mode)) throw new Error('invalid mode');
  const s = await getSettings();
  const siteModes = { ...s.siteModes };
  if (mode === s.defaultMode) delete siteModes[key];
  else siteModes[key] = mode;
  if (Object.keys(siteModes).length > MAX_SITE_ENTRIES) throw new Error('too many site rules');
  await chrome.storage.local.set({ siteModes });
  invalidate();
}

// The mode for every site without its own. Sites whose own mode equals the new default no longer
// need an entry. "Off" cannot be the default.
export async function setDefaultMode(mode) {
  if (!MODES.includes(mode) || mode === 'off') throw new Error('invalid default mode');
  const s = await getSettings();
  const siteModes = {};
  for (const [k, m] of Object.entries(s.siteModes)) if (m !== mode) siteModes[k] = m;
  await chrome.storage.local.set({ defaultMode: mode, siteModes });
  invalidate();
}

// ---- notices & per-site destination allowlist (phase 2) ----------------------------------------
const MUTE_AFTER_DISMISSALS = 3;

let prefCache = null;

async function prefs() {
  if (prefCache) return prefCache;
  const g = prefGen;
  const s = /** @type {Record<string, any>} */ (await chrome.storage.local.get(['noticeMode', 'noticeMuted', 'noticeDismissals', 'allowedDestinations'])); // checked below
  const value = {
    noticeMode: NOTICE_MODES.includes(s.noticeMode) ? s.noticeMode : 'smart',
    noticeMuted: s.noticeMuted && typeof s.noticeMuted === 'object' ? s.noticeMuted : {},
    noticeDismissals: s.noticeDismissals && typeof s.noticeDismissals === 'object' ? s.noticeDismissals : {},
    allowedDestinations: s.allowedDestinations && typeof s.allowedDestinations === 'object' ? s.allowedDestinations : {},
  };
  if (g === prefGen) prefCache = value;
  return value;
}

export async function getNoticePrefs(siteKey) {
  const p = await prefs();
  return { noticeMode: p.noticeMode, muted: !!(siteKey && p.noticeMuted[siteKey]) };
}

export async function setNoticeMode(mode) {
  if (!NOTICE_MODES.includes(mode)) throw new Error('invalid notice mode');
  await chrome.storage.local.set({ noticeMode: mode });
  invalidatePrefs();
}

export async function setSiteMuted(siteKey, muted) {
  if (!isValidSiteKey(siteKey)) throw new Error('invalid site');
  const p = await prefs();
  const noticeMuted = { ...p.noticeMuted };
  const noticeDismissals = { ...p.noticeDismissals };
  if (muted) noticeMuted[siteKey] = true;
  else { delete noticeMuted[siteKey]; delete noticeDismissals[siteKey]; }
  await chrome.storage.local.set({ noticeMuted, noticeDismissals });
  invalidatePrefs();
}

// Counts a dismissal (at most once per page load, enforced by the caller). Returns true when the
// site has just been muted.
export async function noteDismissal(siteKey) {
  if (!isValidSiteKey(siteKey)) return false;
  const p = await prefs();
  const noticeDismissals = { ...p.noticeDismissals, [siteKey]: (p.noticeDismissals[siteKey] || 0) + 1 };
  const muteNow = noticeDismissals[siteKey] >= MUTE_AFTER_DISMISSALS;
  const noticeMuted = muteNow ? { ...p.noticeMuted, [siteKey]: true } : p.noticeMuted;
  await chrome.storage.local.set({ noticeDismissals, noticeMuted });
  invalidatePrefs();
  return muteNow;
}

export async function getAllowedDestinations(siteKey) {
  const p = await prefs();
  return Array.isArray(p.allowedDestinations[siteKey]) ? p.allowedDestinations[siteKey].slice() : [];
}

export async function isAllowedDestination(sourceUrl, targetUrl) {
  const src = siteKeyOf(sourceUrl);
  const dst = siteKeyOf(targetUrl);
  if (!src || !dst) return false;
  return (await getAllowedDestinations(src)).includes(dst);
}

export async function allowDestination(siteKey, destKey) {
  if (!isValidSiteKey(siteKey) || !isValidSiteKey(destKey)) throw new Error('invalid site');
  const p = await prefs();
  const list = Array.isArray(p.allowedDestinations[siteKey]) ? p.allowedDestinations[siteKey] : [];
  if (list.includes(destKey)) return;
  if (list.length >= MAX_ALLOWED_PER_SITE) throw new Error('too many allowed destinations');
  await chrome.storage.local.set({ allowedDestinations: { ...p.allowedDestinations, [siteKey]: [...list, destKey] } });
  invalidatePrefs();
}

export async function removeAllowedDestination(siteKey, destKey) {
  const p = await prefs();
  const list = Array.isArray(p.allowedDestinations[siteKey]) ? p.allowedDestinations[siteKey] : [];
  const next = list.filter((d) => d !== destKey);
  const allowedDestinations = { ...p.allowedDestinations };
  if (next.length) allowedDestinations[siteKey] = next;
  else delete allowedDestinations[siteKey];
  await chrome.storage.local.set({ allowedDestinations });
  invalidatePrefs();
}

// Removes a site's own mode (it follows the default again).
export async function clearSiteMode(key) {
  const s = await getSettings();
  if (!(key in s.siteModes)) return;
  const siteModes = { ...s.siteModes };
  delete siteModes[key];
  await chrome.storage.local.set({ siteModes });
  invalidate();
}

// ---- on/off switches for the protections of later phases ---------------------------------------
export async function getToggles() {
  if (toggleCache) return toggleCache;
  const g = toggleGen;
  const { toggles } = await chrome.storage.local.get('toggles');
  const value = Object.freeze({ ...TOGGLE_DEFAULTS, ...sanitizeToggles(toggles) });
  if (g === toggleGen) toggleCache = value;
  return value;
}

// Site sets stored as { site: true }: sites allowed to ask for notifications (the push guard is
// not injected there) and sites the user trusts despite a look-alike warning.
export async function getSiteSet(storageKey) {
  const r = await chrome.storage.local.get(storageKey);
  const v = r[storageKey];
  if (!v || typeof v !== 'object') return [];
  return Object.keys(v).filter((k) => isValidSiteKey(k) && v[k] === true).sort();
}

export async function setInSiteSet(storageKey, key, on) {
  if (!isValidSiteKey(key)) throw new Error('invalid site');
  const r = await chrome.storage.local.get(storageKey);
  const next = r[storageKey] && typeof r[storageKey] === 'object' ? { ...r[storageKey] } : {};
  if (on) next[key] = true;
  else delete next[key];
  if (Object.keys(next).length > MAX_SITE_ENTRIES) throw new Error('too many sites');
  await chrome.storage.local.set({ [storageKey]: next });
}

export const getPushAllowed = () => getSiteSet('pushAllowed');
export const setPushAllowed = (key, allowed) => setInSiteSet('pushAllowed', key, allowed);
export const getPhishingTrusted = () => getSiteSet('phishingTrusted');
export const setPhishingTrusted = (key, trusted) => setInSiteSet('phishingTrusted', key, trusted);
// Sites where overlays and scroll locks are removed automatically (phase 5).
export const getAutoOverlay = () => getSiteSet('autoOverlay');
export const setAutoOverlay = (key, on) => setInSiteSet('autoOverlay', key, on);

export async function setToggle(key, value) {
  if (!Object.prototype.hasOwnProperty.call(TOGGLE_DEFAULTS, key) || typeof value !== 'boolean') throw new Error('invalid setting');
  const { toggles } = await chrome.storage.local.get('toggles');
  await chrome.storage.local.set({ toggles: { ...sanitizeToggles(toggles), [key]: value } });
  invalidateToggles();
}

// ---- "Ask before downloading" ------------------------------------------------------------------
// Before 1.8 there was an on/off "Dangerous downloads" switch: someone who had switched it off is
// never asked, the closest to what they chose. Read at each download (rare), so no cache.
export async function getDownloadAsk() {
  const { downloadAsk, toggles } = /** @type {Record<string, any>} */ (await chrome.storage.local.get(['downloadAsk', 'toggles'])); // checked below
  if (DOWNLOAD_ASK.includes(downloadAsk)) return downloadAsk;
  return toggles && typeof toggles === 'object' && toggles.downloads === false ? 'never' : 'programs';
}

export async function setDownloadAsk(value) {
  if (!DOWNLOAD_ASK.includes(value)) throw new Error('invalid setting');
  await chrome.storage.local.set({ downloadAsk: value });
}

// ---- everything at once: options page, backup, reset -------------------------------------------
export async function getAllSettings() {
  const [s, p, toggles, push, trusted, auto, https, userBlocked, downloadAsk] = await Promise.all([getSettings(), prefs(), getToggles(), getPushAllowed(), getPhishingTrusted(), getAutoOverlay(), getSiteSet('httpsExceptions'), getSiteSet('userBlocked'), getDownloadAsk()]);
  return {
    defaultMode: s.defaultMode,
    siteModes: { ...s.siteModes },
    noticeMode: p.noticeMode,
    noticeMuted: { ...p.noticeMuted },
    allowedDestinations: JSON.parse(JSON.stringify(p.allowedDestinations)),
    toggles: { ...toggles },
    pushAllowed: Object.fromEntries(push.map((k) => [k, true])),
    phishingTrusted: Object.fromEntries(trusted.map((k) => [k, true])),
    autoOverlay: Object.fromEntries(auto.map((k) => [k, true])),
    httpsExceptions: Object.fromEntries(https.map((k) => [k, true])),
    userBlocked: Object.fromEntries(userBlocked.map((k) => [k, true])),
    downloadAsk,
  };
}

export async function exportSettings() {
  const all = await getAllSettings();
  // Only what differs from a fresh install is meaningful, but exporting everything is clearer.
  return buildBackup(all, chrome.runtime.getManifest().version);
}

/** Replaces the settings found in the backup (validated); returns how many entries were dropped. */
export async function importSettings(data) {
  const { settings, dropped } = sanitizeBackup(data);
  const remove = SETTINGS_KEYS.filter((k) => !(k in settings));
  if (remove.length) await chrome.storage.local.remove(remove);
  await chrome.storage.local.set({ ...settings, noticeDismissals: {} });
  invalidate(); invalidatePrefs(); invalidateToggles();
  return { dropped, imported: Object.keys(settings).length };
}

export async function resetSettings() {
  await chrome.storage.local.remove([...RESET_KEYS]);
  invalidate(); invalidatePrefs(); invalidateToggles();
}
