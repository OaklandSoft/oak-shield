// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — pages that the browser itself does not let any extension script: Edge's new tab
 * page and the extension stores. OakShield cannot see the user's clicks there, so a tab they open
 * must not be judged "opened without a click" (tab-guard.js asks the browser as well before it
 * lets one through). Pure module: no chrome.* calls.
 *
 * Only these exact hosts over https count: a site cannot pretend to be one (it does not control
 * their DNS), and look-alikes ("chromewebstore.google.com.evil.example", "evil.example/?ntp.msn.com",
 * user names in the URL, http://) do not match.
 */
const PROTECTED = Object.freeze([
  { host: 'ntp.msn.com', path: '/edge/ntp' },          // Microsoft Edge new tab page
  { host: 'ntp.msn.cn', path: '/edge/ntp' },           // the same, in China
  { host: 'chromewebstore.google.com', path: '/' },    // Chrome Web Store
  { host: 'chrome.google.com', path: '/webstore' },    // the old Chrome Web Store address
  { host: 'microsoftedge.microsoft.com', path: '/addons' }, // Microsoft Edge Add-ons
]);

/** True for a page of PROTECTED (see above). */
export function isBrowserProtectedPage(url) {
  let u;
  try { u = new URL(String(url || '')); } catch (_) { return false; }
  if (u.protocol !== 'https:' || u.username || u.password) return false;
  return PROTECTED.some(({ host, path }) => u.hostname === host &&
    (path === '/' || u.pathname === path || u.pathname.startsWith(path + '/')));
}
