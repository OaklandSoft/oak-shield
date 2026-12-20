// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — background service worker entry point.
// Listeners are registered synchronously at top level so Chrome can wake the worker for them.
import '../shared/site.js';
import '../shared/policy.js';
import '../shared/safety.js';
import '../shared/lookalike.js';
import { syncMainWorldScripts } from './registration.js';
import { installTabGuard } from './tab-guard.js';
import { installMessaging } from './messaging.js';
import { refreshAllIcons } from './badge.js';
import { installLists, syncRulesets, showHttpsFallback } from './lists.js';
import { installHttps, syncHttps } from './https.js';
import { applyWebRtc } from './webrtc.js';
import { installDownloads } from './downloads.js';
import { installDownloadAsk } from './download-ask.js';
import { syncUserList } from './user-list.js';
import { installListUpdates, scheduleListUpdates } from './list-update.js';
import { recordInstall } from './news.js';

installTabGuard();
installMessaging();
installLists();
installHttps(showHttpsFallback);
installDownloads();
installDownloadAsk();
installListUpdates();

function syncAll() {
  syncMainWorldScripts().catch((e) => console.error('OakShield: script registration failed', e));
  syncRulesets().catch((e) => console.error('OakShield: block lists failed', e));
  syncHttps().catch((e) => console.error('OakShield: HTTPS rule failed', e));
  applyWebRtc().catch((e) => console.error('OakShield: WebRTC setting failed', e));
  syncUserList().catch((e) => console.error('OakShield: user block list failed', e));
  scheduleListUpdates().catch((e) => console.error('OakShield: list update schedule failed', e));
}

chrome.runtime.onInstalled.addListener((details) => {
  recordInstall(details).catch((e) => console.error('OakShield: update notice failed', e));
  syncAll();
  refreshAllIcons().catch(() => {});
});

chrome.runtime.onStartup.addListener(syncAll);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.siteModes || changes.defaultMode || changes.toggles || changes.pushAllowed || changes.autoOverlay) {
    syncMainWorldScripts().catch((e) => console.error('OakShield: script registration failed', e));
    refreshAllIcons().catch(() => {});
  }
  if (changes.toggles) syncRulesets().catch((e) => console.error('OakShield: block lists failed', e));
  if (changes.toggles || changes.httpsExceptions) syncHttps().catch((e) => console.error('OakShield: HTTPS rule failed', e));
  // Import and reset change the list without going through setUserBlocked.
  if (changes.userBlocked) syncUserList().catch((e) => console.error('OakShield: user block list failed', e));
  if (changes.toggles) applyWebRtc().catch((e) => console.error('OakShield: WebRTC setting failed', e));
});
