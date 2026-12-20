// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — downloads. Two kinds of decision (shared/safety.js decideDownload):
 *   - blocked without asking: programs built in the page (blob:/data:, "HTML smuggling"), double
 *     extensions ("invoice.pdf.exe") and what fake "update your browser" pages offer; with "never
 *     ask", also programs that start without a click. Cancelled before they are saved, and the page
 *     shows a notice whose "Download anyway" downloads the same address again (marked as ours);
 *   - asked ("Ask before downloading": programs, or every file): download-ask.js.
 *
 * onDeterminingFilename is used because the browser waits for it before saving the file: the
 * decision is made while nothing has been written to the Downloads folder yet.
 *
 * The page a download came from is found through its referrer. A page can send none (referrer
 * policy "no-referrer"): such a download is still asked about, the question just cannot name the
 * page; only "a program started without a click" (never-ask mode) needs the page, and is skipped.
 */
import { getToggles, getDownloadAsk } from './settings.js';
import { askAbout, takeRetry } from './download-ask.js';
import { getClick, getContextClick } from './tab-guard.js';
import { recordBlocked } from './badge.js';
import { notifyBlock } from './notices.js';

const S = globalThis.__oakSafety;
const { policy, site } = globalThis.__oakShared;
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

// A click on the same site as the page that starts the download: one on a search result or an ad
// does not count for the page it led to.
function clickedRecently(tabId, pageUrl) {
  const now = Date.now();
  const c = getClick(tabId);
  const sameSite = !!c && (!c.site || c.site === site.siteOf(pageUrl));
  if (c && sameSite && !c.overlay && now - c.t >= -1000 && now - c.t <= CLICK_WINDOW_MS) return true;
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
  if (item.byExtensionId === chrome.runtime.id) return; // "Download anyway", or asked and allowed
  const name = item.filename || '';
  const url = item.finalUrl || item.url || '';
  if (takeRetry(url, S.baseName(name))) return; // allowed in the question window after it was stopped
  const [toggles, ask] = await Promise.all([getToggles(), getDownloadAsk()]);
  const f = S.classifyFile(name);
  if (ask !== 'all' && !f.dangerous && !f.archive) return; // fast path: documents, media…

  const tab = await sourceTab(item);
  const signals = tab && toggles.fakeUpdate ? await pageSignals(tab.id) : {};
  const reason = S.decideDownload({
    name, url,
    fromPage: !!tab || /^(blob|data):/i.test(url),
    clicked: tab ? clickedRecently(tab.id, tab.url || '') : false,
    fakeUpdatePage: signals.fakeUpdate === true,
    ask, fakeUpdate: toggles.fakeUpdate,
  });
  if (!reason) return;

  if (reason === 'ask') {
    const page = tab ? site.siteOf(tab.url || '') || '' : '';
    const answer = await askAbout(item, { file: S.baseName(name), page, program: f.dangerous });
    if (answer !== 'allow') await chrome.downloads.cancel(item.id).catch(() => {});
    return;
  }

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
