// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — navigations started by OakShield itself (user chose "Continue" / an allowed
// destination), so the tab guard does not treat them as redirects to undo.
const { policy } = globalThis.__oakShared;
const expected = new Map(); // tabId -> { url, t }
const TTL_MS = 10000;

export function expectNavigation(tabId, url) {
  expected.set(tabId, { url, t: Date.now() });
}

export function consumeExpected(tabId, url) {
  const e = expected.get(tabId);
  if (!e) return false;
  if (Date.now() - e.t > TTL_MS) {
    expected.delete(tabId);
    return false;
  }
  if (policy.urlMatches(url, e.url)) {
    expected.delete(tabId);
    return true;
  }
  return false;
}

// Same test without consuming (used when the navigation starts; consumed when it commits).
export function isExpected(tabId, url) {
  const e = expected.get(tabId);
  return !!e && Date.now() - e.t <= TTL_MS && policy.urlMatches(url, e.url);
}

export function forgetExpected(tabId) {
  expected.delete(tabId);
}
