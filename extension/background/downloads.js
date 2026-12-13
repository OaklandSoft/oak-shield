// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — dangerous downloads (phase 3). Executables and scripts that start without a click
 * in the page, files built in the page (blob:/data:, "HTML smuggling"), double extensions
 * ("invoice.pdf.exe") and archives/executables offered by fake "update your browser" pages are
 * cancelled before they are saved, and the page shows a notice. For http(s) downloads the notice
 * offers "Download anyway", which downloads the same address again (marked as ours, not checked).
 *
 * onDeterminingFilename is used because the browser waits for it before saving the file: the
 * decision is made while nothing has been written to the Downloads folder yet.
 */
import { getToggles } from './settings.js';
import { getClick, getContextClick } from './tab-guard.js';
import { recordBlocked } from './badge.js';
import { notifyBlock } from './notices.js';

const S = globalThis.__oakSafety;
const { policy } = globalThis.__oakShared;
const CLICK_WINDOW_MS = 10000; // "Your download starts in 5 seconds…" after the user's click

function originOf(url) {
  try {
    const u = new URL(/^blob:/i.test(url) ? url.slice(5) : url);
    return u.origin === 'null' ? '' : u.origin;
  } catch (_) {
    return '';
  }
}

// The tab whose page started the download (DownloadItem has no tabId).
async function sourceTab(item) {
  const ref = item.referrer || '';
  const blobOrigin = /^blob:/i.test(item.url) ? originOf(item.url) : '';
  if (!ref && !blobOrigin) return null;
  const tabs = await chrome.tabs.query({});
  const score = (t) => (t.active ? 2 : 0) + (t.highlighted ? 1 : 0);
  const pick = (list) => list.sort((a, b) => score(b) - score(a))[0] || null;
  if (ref) {
    const exact = tabs.filter((t) => t.url === ref);
    if (exact.length) return pick(exact);
  }
  const origin = blobOrigin || originOf(ref);
  return origin ? pick(tabs.filter((t) => originOf(t.url || '') === origin)) : null;
}

function clickedRecently(tabId) {
  const now = Date.now();
  const c = getClick(tabId);
  if (c && !c.overlay && now - c.t >= -1000 && now - c.t <= CLICK_WINDOW_MS) return true;
  const ctx = getContextClick(tabId); // "Save link as…" from the context menu
  return !!ctx && policy.isFresh(ctx, now);
}

async function pageSignals(tabId) {
  try {
    return (await chrome.tabs.sendMessage(tabId, { type: 'oak:pageSignals' }, { frameId: 0 })) || {};
  } catch (_) {
    return {};
  }
}

async function judge(item) {
  if (item.byExtensionId === chrome.runtime.id) return; // the user chose "Download anyway"
  const toggles = await getToggles();
  if (!toggles.downloads && !toggles.fakeUpdate) return;
  const name = item.filename || '';
  const url = item.finalUrl || item.url || '';
  const f = S.classifyFile(name);
  if (!f.dangerous && !f.archive) return; // fast path: documents, media…

  const tab = await sourceTab(item);
  const signals = tab && toggles.fakeUpdate ? await pageSignals(tab.id) : {};
  const reason = S.decideDownload({
    name, url,
    fromPage: !!tab || /^(blob|data):/i.test(url),
    clicked: tab ? clickedRecently(tab.id) : false,
    fakeUpdatePage: signals.fakeUpdate === true,
    downloads: toggles.downloads, fakeUpdate: toggles.fakeUpdate,
  });
  if (!reason) return;

  await chrome.downloads.cancel(item.id).catch(() => {});
  if (!tab) return;
  const entry = await recordBlocked(tab.id, { url, reason, src: 'browser', kind: 'download', file: S.baseName(name) });
  await notifyBlock(tab.id, tab.url || '', entry, getClick(tab.id));
}

export function installDownloads() {
  chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
    // Always answer (keeping the browser's own name), after the decision.
    judge(item).catch((e) => console.error('OakShield downloads:', e)).finally(() => suggest());
    return true;
  });
}
