// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — message router. Web pages cannot message the extension (no externally_connectable);
// content-script messages only feed click records, the block log and notice choices; settings
// changes are accepted only from the extension's own pages.
import { noteClick, getClick } from './tab-guard.js';
import { recordBlocked, getTabBlocks, getEntry } from './badge.js';
import {
  getSettings, modeForUrl, setSiteMode, setDefaultMode, siteKeyOf, MODES, isAllowedDestination,
  getNoticePrefs, setNoticeMode, setSiteMuted, getAllowedDestinations, removeAllowedDestination,
  clearSiteMode, getAllSettings, exportSettings, importSettings, resetSettings, setToggle, setDownloadAsk, isValidSiteKey,
  setPushAllowed, setPhishingTrusted, getAutoOverlay, setAutoOverlay, getToggles,
} from './settings.js';
import { MAX_BACKUP_BYTES } from './schema.js';
import { getHttpsState, setHttpsException, removeSessionException } from './https.js';
import { getWebRtcState, applyWebRtc } from './webrtc.js';
import { checkWebRtc } from './webrtc-check.js';
import { requireUnlocked, pinStatus, unlock, lock, setPin, removePin, recoverPin } from './pin.js';
import { getBlockedInfo, continueBlocked, unblockUserSite, getExceptions, removeException } from './lists.js';
import { setUserBlocked } from './user-list.js';
import { checkLists, getListStatus } from './list-update.js';
import { onPhishCheck, onCloneCheck, onDeviceCodeCheck } from './phishing.js';
import { notifyBlock, openBlocked, handleNoticeAction, onOverlayHidden } from './notices.js';
import { getNewsPending, markNewsSeen } from './news.js';
// With a PIN set, the messages marked "pin" there need the unlock window (see pin.js). Reading
// state, the overlay tool and "open once" from the popup's log stay free.
import { NEEDS_PIN } from './message-types.js';
import { listAsks, answerAsk } from './download-ask.js';

const { site, policy } = globalThis.__oakShared;
const EXTENSION_ORIGIN = chrome.runtime.getURL('');
// Extension pages allowed to change settings. The warning page is web-accessible (a site could
// load it in a frame), so it only gets its own two messages, and only from a tab's top frame.
const SETTINGS_PAGES = new Set(['/popup/popup.html', '/options/options.html']);
const BLOCKED_PAGE_PATH = '/blocked/blocked.html';
// "Ask before downloading" window (not web-accessible): only reads the questions and answers them.
const ASK_PAGE_PATH = '/ask/ask.html';

function pagePath(url) {
  try { return new URL(url).pathname; } catch (_) { return ''; }
}

async function handleBlockedPage(msg, sender) {
  if (!sender.tab || sender.frameId !== 0) throw new Error('not allowed');
  if (msg.type === 'oak:blockedInfo') return (await getBlockedInfo(sender.tab.id)) || {};
  if (msg.type === 'oak:pinStatus') return pinStatus();
  if (msg.type === 'oak:unlock') return unlock(msg.pin);
  if (msg.type === 'oak:blockedContinue') {
    await requireUnlocked(); // with a PIN, opening a blocked site needs it too
    await continueBlocked(sender.tab.id);
    return { ok: true };
  }
  if (msg.type === 'oak:blockedUnblockUser') {
    await requireUnlocked(); // changes the user's list
    await unblockUserSite(sender.tab.id);
    return { ok: true };
  }
  throw new Error('unknown message');
}
async function handleAskPage(msg) {
  if (msg.type === 'oak:getDownloadAsks') return { asks: await listAsks() };
  if (msg.type === 'oak:answerDownload' && Number.isInteger(msg.id)) return answerAsk(msg.id, msg.allow === true);
  throw new Error('unknown message');
}
const NOTICE_ACTIONS = new Set(['once', 'always', 'dismiss', 'leave', 'trust']);
// What the page-world guards may report (downloads and look-alike warnings come from the background).
const PAGE_SAFETY_KINDS = new Set(['clipboard', 'protocol', 'scam', 'push']);


async function handleUi(msg) {
  if (NEEDS_PIN.has(msg.type)) await requireUnlocked();
  switch (msg.type) {
    case 'oak:pinStatus':
      return pinStatus();
    case 'oak:unlock':
      return unlock(msg.pin);
    case 'oak:lock':
      return lock();
    case 'oak:setPin':
      return setPin(msg.pin);
    case 'oak:removePin':
      return removePin();
    case 'oak:recoverPin':
      return recoverPin(msg.code);
    case 'oak:getState': {
      const tab = await chrome.tabs.get(Number(msg.tabId));
      const url = tab.url || tab.pendingUrl || '';
      const supported = site.isWebUrl(url);
      const siteKey = siteKeyOf(url);
      const { defaultMode } = await getSettings();
      const { noticeMode, muted } = await getNoticePrefs(siteKey);
      return {
        supported,
        isFile: /^file:/i.test(url),
        fileAccess: /^file:/i.test(url) ? await chrome.extension.isAllowedFileSchemeAccess() : false,
        host: supported ? site.hostOf(url) : '',
        site: siteKey,
        mode: supported ? await modeForUrl(url) : 'off',
        defaultMode,
        noticeMode,
        muted,
        allowed: siteKey ? await getAllowedDestinations(siteKey) : [],
        autoOverlay: siteKey ? (await getAutoOverlay()).includes(siteKey) : false,
        newsPending: await getNewsPending(),
        ...(await getTabBlocks(tab.id)),
      };
    }
    // "What's new" was opened: not a setting, so no PIN.
    case 'oak:newsSeen':
      await markNewsSeen();
      return { ok: true };
    case 'oak:setMode':
      if (!MODES.includes(msg.mode)) throw new Error('invalid mode');
      await setSiteMode(String(msg.site), msg.mode);
      return { ok: true };
    case 'oak:setDefaultMode':
      await setDefaultMode(String(msg.mode));
      return { ok: true };
    case 'oak:setNoticeMode':
      await setNoticeMode(String(msg.noticeMode));
      return { ok: true };
    case 'oak:setMuted':
      await setSiteMuted(String(msg.site), msg.muted === true);
      return { ok: true };
    case 'oak:removeAllowed':
      await removeAllowedDestination(String(msg.site), String(msg.dest));
      return { ok: true };
    // ---- options page ----
    case 'oak:getOptions': {
      const [all, fileAccess, https, webrtcState, pin, lists, newsPending] = await Promise.all([
        getAllSettings(), chrome.extension.isAllowedFileSchemeAccess(), getHttpsState(), getWebRtcState(), pinStatus(), getListStatus(),
        getNewsPending()]);
      return { ...all, fileAccess, version: chrome.runtime.getManifest().version, https, webrtcState, pin, lists, newsPending };
    }
    case 'oak:clearSiteMode':
      if (!isValidSiteKey(String(msg.site))) throw new Error('invalid site');
      await clearSiteMode(String(msg.site));
      return { ok: true };
    case 'oak:setDownloadAsk':
      await setDownloadAsk(String(msg.value));
      return { ok: true };
    case 'oak:setToggle':
      await setToggle(String(msg.key), msg.value);
      // Applied before answering: the settings page drops the 'privacy' permission right after.
      if (msg.key === 'webrtc') await applyWebRtc();
      return { ok: true };
    case 'oak:checkWebRtc':
      return checkWebRtc();
    case 'oak:setHttpsException':
      await setHttpsException(String(msg.site), msg.on === true);
      return { ok: true };
    case 'oak:removeHttpsSession':
      await removeSessionException(String(msg.host));
      return { ok: true };
    case 'oak:exportSettings':
      return { backup: await exportSettings() };
    case 'oak:importSettings': {
      // Parsed here, not in the page, so the size limit and the validation cannot be skipped.
      if (typeof msg.text !== 'string' || msg.text.length > MAX_BACKUP_BYTES) throw new Error('file too large');
      let data;
      try { data = JSON.parse(msg.text); } catch (_) { throw new Error('not valid JSON'); }
      return await importSettings(data);
    }
    case 'oak:resetSettings':
      await resetSettings();
      return { ok: true };
    case 'oak:setPhishingTrusted':
      await setPhishingTrusted(String(msg.site), msg.trusted === true);
      return { ok: true };
    case 'oak:setAutoOverlay':
      await setAutoOverlay(String(msg.site), msg.on === true);
      return { ok: true };
    case 'oak:setPushAllowed':
      await setPushAllowed(String(msg.site), msg.allowed === true);
      return { ok: true };
    case 'oak:setUserBlocked':
      await setUserBlocked(String(msg.site), msg.on === true);
      return { ok: true };
    case 'oak:blockTabSite': {
      // Toolbar popup: "Block this site". The site is taken from the tab itself, then the tab
      // reloads so the warning page replaces it at once.
      const tab = await chrome.tabs.get(Number(msg.tabId));
      const key = siteKeyOf(tab.url || '');
      if (!key) throw new Error('unsupported page');
      await setUserBlocked(key, true);
      await chrome.tabs.reload(tab.id);
      return { ok: true, site: key };
    }
    case 'oak:checkLists':
      // Answers at once; the settings page follows the progress through 'oak:listProgress'.
      checkLists().catch((e) => console.error('OakShield: list update failed', e));
      return { ok: true };
    case 'oak:getListExceptions':
      return { exceptions: await getExceptions() };
    case 'oak:removeListException':
      await removeException(msg.id);
      return { ok: true };
    case 'oak:removeOverlays': {
      // Only on the user's request from the toolbar popup; top frame of a web page only.
      const tabId = Number(msg.tabId);
      const tab = await chrome.tabs.get(tabId);
      if (!site.isWebUrl(tab.url || '') && !/^file:/i.test(tab.url || '')) throw new Error('unsupported page');
      const [res] = await chrome.scripting.executeScript({ target: { tabId, frameIds: [0] }, files: ['content/unblock.js'] });
      const r = (res && res.result) || {};
      return { layers: Number(r.layers) || 0, unlocked: r.unlocked === true };
    }
    case 'oak:allowOnce': {
      const tabId = Number(msg.tabId);
      await openBlocked(tabId, await getEntry(tabId, String(msg.id)));
      return { ok: true };
    }
    default:
      throw new Error('unknown message');
  }
}

// Tabs (and the page) where fake verification steps were already reported.
const lureTabs = new Map(); // tabId -> top-frame URL

// A block performed by the page-level guard (reported through our isolated content script).
async function onPageBlocked(tab, msg) {
  const reason = policy.REASONS.includes(msg.reason) ? msg.reason : 'other';
  const url = msg.url.slice(0, 2048);
  const sourceUrl = tab.url || '';
  const click = getClick(tab.id);

  // Anti-malware guard (clipboard, protocols, tech-support scam, push): log and tell the user.
  // The page could forge these reports, so they never allow or open anything.
  const safetyKind = policy.SAFETY_KINDS[reason];
  if (msg.kind === 'safety' || safetyKind) {
    if (!PAGE_SAFETY_KINDS.has(safetyKind)) return;
    // Fake "verify you are human" steps: reported by the isolated script, which runs whatever the
    // switches say, so the ClickFix switch is checked here. Once per page.
    if (reason === 'clickfix-lure') {
      if (!(await getToggles()).clickfix || lureTabs.get(tab.id) === sourceUrl) return;
      lureTabs.set(tab.id, sourceUrl);
      // Every frame of the tab stops page scripts from copying anything, from now on.
      chrome.tabs.sendMessage(tab.id, { type: 'oak:lureMode' }).catch(() => {});
    }
    const entry = await recordBlocked(tab.id, { url, reason, src: 'page', kind: safetyKind });
    await notifyBlock(tab.id, sourceUrl, entry, click);
    return;
  }
  const kind = msg.kind === 'redirect' ? 'redirect' : 'popup';

  // The user allowed this destination on this site: carry it out (needs a real, fresh click).
  if (site.isWebUrl(url) && policy.isFresh(click, Date.now()) && await isAllowedDestination(sourceUrl, url)) {
    await openBlocked(tab.id, { url, kind });
    return;
  }
  const entry = await recordBlocked(tab.id, { url, reason, src: 'page', kind });
  await notifyBlock(tab.id, sourceUrl, entry, click);
}

export function installMessaging() {
  chrome.tabs.onRemoved.addListener((tabId) => lureTabs.delete(tabId));
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return false;
    if (sender.id !== chrome.runtime.id) return false;

    // Extension pages (toolbar popup, or the same page opened in a tab) are identified by origin;
    // anything else carrying a tab is one of our content scripts running in a web page.
    const fromExtensionPage = typeof sender.url === 'string' && sender.url.startsWith(EXTENSION_ORIGIN);
    if (!fromExtensionPage && sender.tab) {
      const tab = sender.tab;
      if (msg.type === 'oak:click') {
        noteClick(tab.id, msg.click, tab.url || '');
      } else if (msg.type === 'oak:blocked' && typeof msg.url === 'string' && typeof msg.reason === 'string') {
        onPageBlocked(tab, msg).catch((e) => console.error('OakShield:', e));
      } else if (msg.type === 'oak:phishCheck' && (msg.trigger === 'load' || msg.trigger === 'password')) {
        onPhishCheck(tab, sender.frameId, String(sender.url || ''), msg.trigger).catch((e) => console.error('OakShield:', e));
      } else if (msg.type === 'oak:cloneCheck' && typeof msg.brand === 'string') {
        onCloneCheck(tab, sender.frameId, String(sender.url || ''), msg.brand.slice(0, 40)).catch((e) => console.error('OakShield:', e));
      } else if (msg.type === 'oak:deviceCodeCheck' && sender.frameId === 0 && typeof msg.url === 'string') {
        onDeviceCodeCheck(tab, String(sender.url || ''), msg.url.slice(0, 2048)).catch((e) => console.error('OakShield:', e));
      } else if (msg.type === 'oak:noticeAction' && sender.frameId === 0 && NOTICE_ACTIONS.has(msg.action)) {
        handleNoticeAction(tab.id, msg.action, msg.id).catch((e) => console.error('OakShield:', e));
      } else if (msg.type === 'oak:overlayHidden' && sender.frameId === 0 && Number.isInteger(msg.token) && msg.token > 0) {
        // Automatic overlay removal (content/unblock.js) took a layer away; checked against the
        // user's list of sites in notices.js.
        onOverlayHidden(tab, msg.token).catch((e) => console.error('OakShield:', e));
      }
      return false;
    }

    if (!fromExtensionPage) return false;
    const path = pagePath(sender.url);
    const handler = path === BLOCKED_PAGE_PATH ? handleBlockedPage(msg, sender)
      : path === ASK_PAGE_PATH ? handleAskPage(msg)
      : SETTINGS_PAGES.has(path) ? handleUi(msg) : Promise.reject(new Error('not allowed'));
    handler.then(sendResponse, (e) => sendResponse({ error: String((e && e.message) || e) }));
    return true; // async response
  });
}
