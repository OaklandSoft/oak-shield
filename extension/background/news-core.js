// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — "What's new" notice after an update. Pure module (no chrome.* calls): decides when
// the popup line "Updated to X · See what's new" and the dot next to "What's new" in the settings
// show. Nothing is fetched: the browser installs the update and tells the extension
// (runtime.onInstalled), and the release notes ship inside the extension (options/news-data.js).

/** Days the notice stays up when nobody opens "What's new". */
export const NEWS_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The flag to store after runtime.onInstalled, or null. Only a real update raises it: not a first
 * install, not a browser update, and not a reload of the same version (unpacked extension).
 */
export function updateFlag(details, version, now) {
  if (!details || details.reason !== 'update') return null;
  const previous = typeof details.previousVersion === 'string' ? details.previousVersion : '';
  if (!previous || previous === version) return null;
  return { version, since: now };
}

/** The version to announce, or null when the stored flag is missing, stale or not this version. */
export function pendingVersion(flag, version, now) {
  if (!flag || typeof flag !== 'object' || flag.version !== version) return null;
  const since = flag.since;
  if (!Number.isFinite(since) || since > now + DAY_MS || now - since > NEWS_DAYS * DAY_MS) return null;
  return version;
}
