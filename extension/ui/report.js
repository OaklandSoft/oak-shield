// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — "Report" links. OakShield never sends an address anywhere itself: a report link copies
 * the address to the clipboard and opens the official form of that service in a new tab; the user
 * pastes it and decides whether to send it. A report to OakShield opens its own issue form with the
 * site's name already written. All addresses checked by hand (December 2026).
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

// Reports to OakShield itself (1.5.0): a GitHub issue form, filled in through the address. Only the
// site's name goes in it (written with brackets so nobody opens it by accident), with the kind of
// report and OakShield's version; the user reads it and decides whether to submit it. A person
// reviews every report ("Review domains" workflow) before anything is blocked or allowed.
export const OAK_ISSUES = 'https://github.com/OaklandSoft/oak-shield/issues/new';
export const OAK_REPORT_TEMPLATES = Object.freeze({ dangerous: '5-report-dangerous.yml', safe: '6-report-safe.yml' });
export const OAK_REVIEW_SOURCE = 'oakshield-review';

/** The site's name for a report: the page's host without "www.", or '' when it is not a public site. */
export function reportDomain(url) {
  let u;
  try { u = new URL(String(url || '')); } catch (_) { return ''; }
  if (!/^https?:$/.test(u.protocol)) return '';
  let host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (host.startsWith('www.')) host = host.slice(4);
  // Not a name a block list can hold: a single label (localhost), an IP address, or bad characters.
  if (!/^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/.test(host)) return '';
  if (/^\d+(\.\d+)*$/.test(host)) return '';
  return host;
}

/** "estafa.example.com" → "estafa[.]example[.]com": shown as text, never turned into a link. */
export const defang = (domain) => String(domain).replace(/\./g, '[.]');

/** The address of the issue form for a report to OakShield: kind is 'dangerous' or 'safe'. */
export function oakReportUrl(kind, domain, version) {
  const template = OAK_REPORT_TEMPLATES[kind];
  if (!template || !reportDomain('https://' + domain)) throw new Error('bad report');
  const u = new URL(OAK_ISSUES);
  u.searchParams.set('template', template);
  u.searchParams.set('title', `${kind === 'safe' ? '[Safe site]' : '[Report]'} ${defang(domain)}`);
  u.searchParams.set('domain', defang(domain));
  u.searchParams.set('version', String(version || ''));
  return u.href;
}

/** Where to report a wrongly blocked site: the list's own maintainers, or null. */
// CERT Polska's warning list has no public form for wrongly listed sites: OakShield reviews those
// reports itself (a reviewed "allow" takes a site out of every source).
export const CERTPL_SOURCE = 'certpl';
const OAK_MISTAKE_SOURCES = new Set([OAK_REVIEW_SOURCE, CERTPL_SOURCE]);

export function mistakeReport(kind, src) {
  if (OAK_MISTAKE_SOURCES.has(src)) return { label: 'reportMistakeOakShield', oak: true };
  return REPORT_MISTAKE_BY_SOURCE[src] || REPORT_MISTAKE[kind] || null;
}

/** Copies `address` (best effort) and opens `formUrl` in a new tab next to the current one. */
export async function openReport(formUrl, address) {
  let copied = false;
  if (address) {
    try { await navigator.clipboard.writeText(address); copied = true; } catch (_) { copied = false; }
  }
  await openNextToCurrent(formUrl);
  return copied;
}

/** Opens OakShield's own report form for `domain` (kind 'dangerous' or 'safe'); nothing is copied. */
export async function openOakReport(kind, domain) {
  await openNextToCurrent(oakReportUrl(kind, domain, chrome.runtime.getManifest().version));
}

async function openNextToCurrent(url) {
  const [current] = await chrome.tabs.query({ active: true, currentWindow: true });
  await chrome.tabs.create({ url, ...(current ? { index: current.index + 1, openerTabId: current.id } : {}) });
}
