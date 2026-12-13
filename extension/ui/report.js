// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — "Report" links. OakShield never sends an address anywhere itself: a report link copies
 * the address to the clipboard and opens the official form of that service in a new tab; the user
 * pastes it and decides whether to send it. All addresses checked by hand (December 2026).
 */

// Dangerous site → services that protect browsers (Google's list is used by Brave too).
export const REPORT_DANGEROUS = Object.freeze([
  { id: 'google-phish', label: 'reportGooglePhish', url: 'https://safebrowsing.google.com/safebrowsing/report_phish/' },
  { id: 'google-malware', label: 'reportGoogleMalware', url: 'https://safebrowsing.google.com/safebrowsing/report_badware/' },
  { id: 'microsoft', label: 'reportMicrosoft', url: 'https://www.microsoft.com/en-us/wdsi/support/report-unsafe-site-guest' },
]);

// Wrongly blocked → whoever maintains the list that blocked it. Each rule names its source in the
// warning page's address (&src=<id>, see scripts/build-lists.mjs); REPORT_MISTAKE is the fallback
// by kind of list.
export const REPORT_MISTAKE = Object.freeze({
  malware: { label: 'reportMistakeMalware', url: 'https://github.com/Phishing-Database/Phishing.Database/issues/new/choose' },
  ads: { label: 'reportMistakeAds', url: 'https://github.com/easylist/easylist/issues' },
});
export const REPORT_MISTAKE_BY_SOURCE = Object.freeze({
  'phishing-database': REPORT_MISTAKE.malware,
  phishdestroy: { label: 'reportMistakePhishDestroy', url: 'https://phishdestroy.io/appeals/' },
  'shadowwhisperer-malware': { label: 'reportMistakeShadowWhisperer', url: 'https://github.com/ShadowWhisperer/BlockLists/issues/new' },
  'easylist-popup': REPORT_MISTAKE.ads,
});

/** Where to report a wrongly blocked site: the list's own maintainers, or null. */
export function mistakeReport(kind, src) {
  return REPORT_MISTAKE_BY_SOURCE[src] || REPORT_MISTAKE[kind] || null;
}

/** Copies `address` (best effort) and opens `formUrl` in a new tab next to the current one. */
export async function openReport(formUrl, address) {
  let copied = false;
  if (address) {
    try { await navigator.clipboard.writeText(address); copied = true; } catch (_) { copied = false; }
  }
  const [current] = await chrome.tabs.query({ active: true, currentWindow: true });
  await chrome.tabs.create({ url: formUrl, ...(current ? { index: current.index + 1, openerTabId: current.id } : {}) });
  return copied;
}
