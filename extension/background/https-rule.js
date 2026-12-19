// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — the HTTPS upgrade rule (phase 6). Pure module so Node unit tests can import it.
export const HTTPS_RULE_ID = 1000000; // far above the list exceptions (lists.js numbers them 1, 2…)
// Hosts with a letter and a dot (no IPv4, no IPv6 literal, no single-label intranet name).
const HOST = '[^/?#:\\[\\]@]*';
export const UPGRADE_REGEX = `^http://${HOST}([a-z]${HOST}\\.|\\.${HOST}[a-z])`;
// Names that only exist on local networks (RFC 6761/6762/8375 and common router names).
export const LOCAL_SUFFIXES = Object.freeze(['localhost', 'local', 'lan', 'home', 'home.arpa', 'internal', 'intranet',
  'corp', 'localdomain', 'test', 'invalid', 'example']);

/**
 * The session rule: top-frame http:// loads → https://, except local names and exceptions.
 * @param {string[]} exceptions
 * @returns {chrome.declarativeNetRequest.Rule}
 */
export function buildUpgradeRule(exceptions) {
  return {
    id: HTTPS_RULE_ID,
    priority: 1,
    action: { type: /** @type {const} */ ('upgradeScheme') },
    condition: {
      regexFilter: UPGRADE_REGEX,
      resourceTypes: ['main_frame'],
      excludedRequestDomains: [...new Set([...LOCAL_SUFFIXES, ...exceptions])],
    },
  };
}
