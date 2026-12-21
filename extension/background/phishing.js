// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — look-alike domains (phase 4). Content scripts only say "this page loaded" (top
 * frame) or "a password field got focus" (any frame); the host is taken from the frame URL the
 * browser reports for the sender, never from the page. Strong imitations (homoglyphs, the brand's
 * real domain inside another one) warn on load; weaker ones (typos, brand + "login") only when a
 * password is about to be typed. Each warning is shown once per page; "I trust this site" is
 * remembered. Also a reminder on the official pages where a device sign-in code is typed.
 */
import { getToggles, getPhishingTrusted, getNoticePrefs, siteKeyOf } from './settings.js';
import { recordBlocked } from './badge.js';
import { isPinSet } from './pin.js';

const { site, lookalike } = globalThis.__oakShared;
const shown = new Map(); // tabId -> { url, keys: Set }

function unicodeHost(host) {
  return host.split('.').map((l) => lookalike.toUnicode(l)).join('.');
}

export function forgetPhishingTab(tabId) {
  shown.delete(tabId);
  deviceShown.delete(tabId);
}

// Official "enter the code shown on your device" pages: a reminder of what the code is for, once
// per page. The browser reports the top frame's address as it was loaded; after history.pushState
// (single-page sites) the content script's current address is used, but only on the same origin
// as the one the browser reports, which a page cannot change.
const deviceShown = new Map(); // tabId -> url
function sameOrigin(a, b) {
  try { return new URL(a).origin === new URL(b).origin; } catch (_) { return false; }
}
export async function onDeviceCodeCheck(tab, senderUrl, pageUrl) {
  const frameUrl = sameOrigin(senderUrl, pageUrl) ? pageUrl : senderUrl;
  if (!lookalike.isDeviceCodePage(frameUrl) || !(await getToggles()).phishing) return;
  if (deviceShown.get(tab.id) === frameUrl) return;
  deviceShown.set(tab.id, frameUrl);
  if ((await getNoticePrefs(siteKeyOf(frameUrl))).noticeMode === 'none') return;
  chrome.tabs.sendMessage(tab.id, { type: 'oak:deviceCodeNotice' }, { frameId: 0 }).catch(() => {});
}

export async function onPhishCheck(tab, frameId, frameUrl, trigger) {
  if (!site.isWebUrl(frameUrl) || !(await getToggles()).phishing) return;
  const host = site.hostOf(frameUrl);
  const v = lookalike.check(host);
  if (!v.suspicious) return;
  if (trigger === 'load' && (frameId !== 0 || v.level !== 'strong')) return;
  const siteKey = siteKeyOf(frameUrl);
  if ((await getPhishingTrusted()).includes(siteKey)) return;

  // Once per page (top-frame URL) and kind of warning.
  const topUrl = tab.url || '';
  let s = shown.get(tab.id);
  if (!s || s.url !== topUrl) { s = { url: topUrl, keys: new Set() }; shown.set(tab.id, s); }
  const key = host + '|' + (trigger === 'load' ? 'load' : 'password');
  if (s.keys.has(key) || (trigger === 'password' && s.keys.has(host + '|load'))) return;
  s.keys.add(key);

  const entry = await recordBlocked(tab.id, { url: frameUrl, reason: 'lookalike-domain', src: 'browser', kind: 'phishing' });
  if ((await getNoticePrefs(siteKey)).noticeMode === 'none') return; // logged and counted only
  const uni = unicodeHost(host);
  chrome.tabs.sendMessage(tab.id, {
    type: 'oak:phishingWarning',
    warning: { id: entry.id, host: uni === host ? host : `${uni} (${host})`, legit: v.legit, password: trigger === 'password', canTrust: !(await isPinSet()) },
  }, { frameId: 0 }).catch(() => {});
}

// Cloned sign-in pages: the content script found the official sign-in fields of a brand on a page.
// The domain is checked again here, from the frame address the browser reports, so a page can only
// make OakShield warn about itself. Shown once per page, before anything is typed (it covers the page);
// "I trust this site" is shared with the look-alike warning.
export async function onCloneCheck(tab, frameId, frameUrl, brand) {
  const sign = lookalike.cloneSign(brand);
  if (!sign || !site.isWebUrl(frameUrl) || !(await getToggles()).phishing) return;
  const host = site.hostOf(frameUrl);
  if (lookalike.isOfficialFor(brand, host)) return;
  const siteKey = siteKeyOf(frameUrl);
  if ((await getPhishingTrusted()).includes(siteKey)) return;

  const topUrl = tab.url || '';
  let s = shown.get(tab.id);
  if (!s || s.url !== topUrl) { s = { url: topUrl, keys: new Set() }; shown.set(tab.id, s); }
  const key = host + '|clone';
  if (s.keys.has(key)) return;
  s.keys.add(key);

  const entry = await recordBlocked(tab.id, { url: frameUrl, reason: 'cloned-login', src: 'browser', kind: 'phishing' });
  if ((await getNoticePrefs(siteKey)).noticeMode === 'none') return; // logged and counted only
  const uni = unicodeHost(host);
  chrome.tabs.sendMessage(tab.id, {
    type: 'oak:phishingWarning',
    warning: { id: entry.id, host: uni === host ? host : `${uni} (${host})`, legit: sign.name, password: true, clone: true, canTrust: !(await isPinSet()) },
  }, { frameId: 0 }).catch(() => {});
}
