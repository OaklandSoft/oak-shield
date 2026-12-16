// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — remembers that the extension was updated, so the popup and the settings can point
// to "What's new" (see news-core.js). Not a setting: no PIN, not in backups.
import { updateFlag, pendingVersion } from './news-core.js';

const KEY = 'newsUpdate';
const version = () => chrome.runtime.getManifest().version;

/** runtime.onInstalled: raise the flag after a real update. */
export async function recordInstall(details) {
  const flag = updateFlag(details, version(), Date.now());
  if (flag) await chrome.storage.local.set({ [KEY]: flag });
}

/** The version to announce, or null. A stale flag is removed. */
export async function getNewsPending() {
  const { [KEY]: flag } = await chrome.storage.local.get(KEY);
  const pending = pendingVersion(flag, version(), Date.now());
  if (!pending && flag !== undefined) await chrome.storage.local.remove(KEY);
  return pending;
}

/** The user opened "What's new" (or the popup's button). */
export async function markNewsSeen() {
  await chrome.storage.local.remove(KEY);
}
