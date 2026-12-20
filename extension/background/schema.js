// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — settings schema: valid values, defaults and validation of backups.
// Pure module (no chrome.* calls) so Node unit tests can import it directly.

export const MODES = Object.freeze(['smart', 'strict', 'ask', 'off']);
export const NOTICE_MODES = Object.freeze(['smart', 'all', 'none']);
// "Ask before downloading": only programs (default), every file, or never (shared/safety.js has the same list).
export const DOWNLOAD_ASK = Object.freeze(['programs', 'all', 'never']);
export const MAX_SITE_ENTRIES = 5000;
export const MAX_ALLOWED_PER_SITE = 200;
export const BACKUP_APP = 'OakShield';
export const BACKUP_FORMAT = 1;
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;

// On/off switches for protections added in later phases. Unknown keys are dropped on import.
export const TOGGLE_DEFAULTS = Object.freeze({
  listMalware: true,   // phase 2: malware / phishing domains (declarativeNetRequest)
  listAds: true,       // phase 2: pop-under / aggressive ad domains
  listAutoUpdate: true, // download the published lists every 6 hours (list-update.js)
  clickfix: true,      // phase 3: dangerous commands copied by pages
  downloads: true,     // up to 1.7: "Dangerous downloads". Replaced by downloadAsk; only read once, to move "off" to "never"
  fakeUpdate: true,    // phase 3: "update your browser" pages that start a download
  protocols: true,     // phase 3: ms-msdt:, search-ms:… from web pages
  techScam: true,      // phase 3: fake tech-support pages
  blockPush: true,     // phase 3: push-notification permission requests
  phishing: true,      // phase 4: look-alike domains
  cosmetic: true,      // phase 5: hide aggressive ad-network boxes
  httpsUpgrade: true,  // phase 6: load pages over https:// when possible
  webrtc: false,       // phase 6: hide the local IP from WebRTC (needs the optional 'privacy' permission)
});

// Keys of chrome.storage.local that make up the user's settings (what backup/reset cover).
// Runtime counters (noticeDismissals) are not exported, but reset clears them too.
export const SETTINGS_KEYS = Object.freeze(['defaultMode', 'siteModes', 'noticeMode', 'noticeMuted', 'allowedDestinations', 'toggles', 'pushAllowed', 'phishingTrusted', 'autoOverlay', 'httpsExceptions', 'userBlocked', 'downloadAsk']);
export const RESET_KEYS = Object.freeze([...SETTINGS_KEYS, 'noticeDismissals']);

export function isValidSiteKey(key) {
  if (typeof key !== 'string' || key.length === 0 || key.length > 253) return false;
  return /^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(key) || /^\d{1,3}(\.\d{1,3}){3}$/.test(key);
}

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;

export function sanitizeToggles(raw, defaults = TOGGLE_DEFAULTS) {
  const out = {};
  if (!isPlainObject(raw)) return out;
  for (const k of Object.keys(defaults)) if (typeof raw[k] === 'boolean') out[k] = raw[k];
  return out;
}

/**
 * Validates an imported backup. Never trusts anything: every key, value and size is checked and
 * anything invalid is dropped (and counted in `dropped`).
 * @returns {{ settings: object, dropped: number }}
 * @throws when the data is not an OakShield backup at all.
 */
export function sanitizeBackup(data, { toggleDefaults = TOGGLE_DEFAULTS } = {}) {
  if (!isPlainObject(data) || data.app !== BACKUP_APP || !isPlainObject(data.settings)) {
    throw new Error('not an OakShield backup');
  }
  if (!Number.isInteger(data.format) || data.format < 1 || data.format > BACKUP_FORMAT) {
    throw new Error('unsupported backup format');
  }
  const s = data.settings;
  const settings = {};
  let dropped = 0;

  if ('defaultMode' in s) {
    if (MODES.includes(s.defaultMode) && s.defaultMode !== 'off') settings.defaultMode = s.defaultMode;
    else dropped++;
  }
  const defaultMode = settings.defaultMode || 'smart';

  if ('siteModes' in s) {
    settings.siteModes = {};
    if (!isPlainObject(s.siteModes)) dropped++;
    else {
      for (const [k, m] of Object.entries(s.siteModes)) {
        if (!isValidSiteKey(k) || !MODES.includes(m) || Object.keys(settings.siteModes).length >= MAX_SITE_ENTRIES) { dropped++; continue; }
        if (m !== defaultMode) settings.siteModes[k] = m;
      }
    }
  }

  if ('noticeMode' in s) {
    if (NOTICE_MODES.includes(s.noticeMode)) settings.noticeMode = s.noticeMode;
    else dropped++;
  }

  if ('downloadAsk' in s) {
    if (DOWNLOAD_ASK.includes(s.downloadAsk)) settings.downloadAsk = s.downloadAsk;
    else dropped++;
  }

  if ('noticeMuted' in s) {
    settings.noticeMuted = {};
    if (!isPlainObject(s.noticeMuted)) dropped++;
    else {
      for (const [k, v] of Object.entries(s.noticeMuted)) {
        if (!isValidSiteKey(k) || v !== true || Object.keys(settings.noticeMuted).length >= MAX_SITE_ENTRIES) { dropped++; continue; }
        settings.noticeMuted[k] = true;
      }
    }
  }

  if ('allowedDestinations' in s) {
    settings.allowedDestinations = {};
    if (!isPlainObject(s.allowedDestinations)) dropped++;
    else {
      for (const [k, list] of Object.entries(s.allowedDestinations)) {
        if (!isValidSiteKey(k) || !Array.isArray(list) || Object.keys(settings.allowedDestinations).length >= MAX_SITE_ENTRIES) { dropped++; continue; }
        const clean = [];
        for (const d of list) {
          if (!isValidSiteKey(d) || clean.includes(d) || clean.length >= MAX_ALLOWED_PER_SITE) { dropped++; continue; }
          clean.push(d);
        }
        if (clean.length) settings.allowedDestinations[k] = clean;
      }
    }
  }

  for (const key of ['pushAllowed', 'phishingTrusted', 'autoOverlay', 'httpsExceptions', 'userBlocked']) {
    if (!(key in s)) continue;
    settings[key] = {};
    if (!isPlainObject(s[key])) { dropped++; continue; }
    for (const [k, v] of Object.entries(s[key])) {
      if (!isValidSiteKey(k) || v !== true || Object.keys(settings[key]).length >= MAX_SITE_ENTRIES) { dropped++; continue; }
      settings[key][k] = true;
    }
  }

  if ('toggles' in s) {
    if (!isPlainObject(s.toggles)) dropped++;
    else {
      settings.toggles = sanitizeToggles(s.toggles, toggleDefaults);
      dropped += Object.keys(s.toggles).length - Object.keys(settings.toggles).length;
    }
  }

  for (const k of Object.keys(s)) if (!SETTINGS_KEYS.includes(k)) dropped++;
  return { settings, dropped };
}

export function buildBackup(settings, version, now = new Date()) {
  return { app: BACKUP_APP, format: BACKUP_FORMAT, version: String(version || ''), exported: now.toISOString(), settings };
}
