// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — the user's own block list. Sites the user blocks (from the toolbar popup or the
 * settings page) are kept in chrome.storage.local as { site: true } and turned into one dynamic
 * declarativeNetRequest rule that works like the static lists: pages and frames of those sites
 * (and their subdomains) go to OakShield's warning page, anything else they serve fails to load.
 * Nothing is sent anywhere.
 */
import { getSiteSet, setInSiteSet } from './settings.js';

export const USER_RULE_ID = 1;
const USER_PRIORITY = 2; // same as the static lists: above the HTTPS upgrade, below "continue" exceptions
/** @type {`${chrome.declarativeNetRequest.ResourceType}`[]} */
const ALL_TYPES = ['main_frame', 'sub_frame', 'script', 'xmlhttprequest', 'image', 'media', 'object', 'websocket',
  'stylesheet', 'font', 'ping', 'other'];

export const getUserBlocked = () => getSiteSet('userBlocked');

export async function setUserBlocked(key, on) {
  await setInSiteSet('userBlocked', key, on);
  await syncUserList(); // applied before answering, so a reload right after already sees it
}

let chain = Promise.resolve();
// Serialised: two quick changes must not interleave their rule updates.
export function syncUserList() {
  chain = chain.then(doSync, doSync);
  return chain;
}

async function doSync() {
  const sites = await getUserBlocked();
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [USER_RULE_ID],
    // requestDomains must not be empty: no sites, no rule.
    addRules: sites.length ? [{
      id: USER_RULE_ID,
      priority: USER_PRIORITY,
      action: { type: 'redirect', redirect: { extensionPath: '/blocked/blocked.html?list=user' } },
      condition: { requestDomains: sites, resourceTypes: ALL_TYPES },
    }] : [],
  });
}
