// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — Settings → Safe browsing center (phase 8; a tab of the settings since 1.3.0):
// OakShield's own status plus step-by-step guides for the browser's secure DNS and protections
// (Brave, Edge and Chrome; general steps for the other Chromium browsers since 1.4.0).
// Extensions cannot read or change those browser settings, so this tab only explains them and
// opens the right settings page.
import { addRenderer, t } from './options.js';
import { detectFrom } from './browser-detect.js';

// Elements by id: each page knows which kind of element each id is (input, button…).
const $ = (/** @type {string} */ id) => /** @type {any} */ (document.getElementById(id));

for (const b of document.querySelectorAll('#center button.copy')) b.textContent = t('centerCopy');

// Shown as brave:// / edge:// / chrome://; opened through chrome:// (Chromium browsers accept it from
// extensions). The general guide names no menu paths: each browser places them differently.
const GUIDES = {
  brave: {
    dnsPage: 'brave://settings/security', dnsOpen: 'chrome://settings/security',
    dnsSteps: ['centerBraveDns1', 'centerBraveDns2', 'centerBraveDns3', 'centerBraveDns4'],
    recs: [
      { title: 'centerBraveShields', text: 'centerBraveShieldsText', page: 'brave://settings/shields', open: 'chrome://settings/shields' },
      { title: 'centerBraveSafe', text: 'centerBraveSafeText', page: 'brave://settings/security', open: 'chrome://settings/security' },
      { title: 'centerBraveWebrtc', text: 'centerBraveWebrtcText', page: 'brave://settings/privacy', open: 'chrome://settings/privacy' },
      { title: 'centerUpdate', text: 'centerUpdateText', page: 'brave://settings/help', open: 'chrome://settings/help' },
      { title: 'centerOneBlocker', text: 'centerOneBlockerText' },
    ],
  },
  edge: {
    dnsPage: 'edge://settings/privacy', dnsOpen: 'chrome://settings/privacy',
    dnsSteps: ['centerEdgeDns1', 'centerEdgeDns2', 'centerEdgeDns3', 'centerEdgeDns4'],
    recs: [
      { title: 'centerEdgeSmartScreen', text: 'centerEdgeSmartScreenText', page: 'edge://settings/privacy', open: 'chrome://settings/privacy' },
      { title: 'centerEdgeTypo', text: 'centerEdgeTypoText', page: 'edge://settings/privacy', open: 'chrome://settings/privacy' },
      { title: 'centerEdgeTracking', text: 'centerEdgeTrackingText', page: 'edge://settings/privacy', open: 'chrome://settings/privacy' },
      { title: 'centerUpdate', text: 'centerUpdateText', page: 'edge://settings/help', open: 'chrome://settings/help' },
      { title: 'centerOneBlocker', text: 'centerOneBlockerText' },
    ],
  },
  chrome: {
    dnsPage: 'chrome://settings/security', dnsOpen: 'chrome://settings/security',
    dnsSteps: ['centerChromeDns1', 'centerChromeDns2', 'centerChromeDns3', 'centerChromeDns4'],
    recs: [
      { title: 'centerChromeSafe', text: 'centerChromeSafeText', page: 'chrome://settings/security', open: 'chrome://settings/security' },
      { title: 'centerChromeHttps', text: 'centerChromeHttpsText', page: 'chrome://settings/security', open: 'chrome://settings/security' },
      { title: 'centerUpdate', text: 'centerUpdateText', page: 'chrome://settings/help', open: 'chrome://settings/help' },
      { title: 'centerOneBlocker', text: 'centerOneBlockerText' },
    ],
  },
  other: {
    dnsLabel: 'centerOpenSettings', dnsOpen: 'chrome://settings/',
    dnsSteps: ['centerOtherDns1', 'centerOtherDns2', 'centerOtherDns3', 'centerOtherDns4'],
    recs: [
      { title: 'centerOtherSafe', text: 'centerOtherSafeText', label: 'centerOpenSettings', open: 'chrome://settings/' },
      { title: 'centerUpdate', text: 'centerOtherUpdateText' },
      { title: 'centerOtherBuiltin', text: 'centerOtherBuiltinText' },
      { title: 'centerOneBlocker', text: 'centerOneBlockerText' },
    ],
  },
};
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function openPage(url) {
  chrome.tabs.create({ url }).catch(() => {});
}

// "Protect your sessions" (1.9.0): what stops a stolen session cookie from being used, with the
// official account pages (opened only when a button is pressed) and the browser's own pages.
const SESSION_STEPS = [
  { title: 'sessPasskeys', text: 'sessPasskeysText', links: [
    ['sessGoogle', 'https://myaccount.google.com/signinoptions/passkeys'],
    ['sessMicrosoft', 'https://account.microsoft.com/security'],
    ['sessApple', 'https://support.apple.com/102195'],
  ] },
  { title: 'sessSignout', text: 'sessSignoutText', links: [
    ['sessGoogle', 'https://myaccount.google.com/device-activity'],
    ['sessMicrosoft', 'https://account.live.com/Activity'],
  ] },
  { title: 'sessUpdate', text: 'sessUpdateText', page: 'settings/help' },
  { title: 'sessExtensions', text: 'sessExtensionsText', page: 'extensions' },
  { title: 'sessCommands', text: 'sessCommandsText' },
];
const SCHEMES = { brave: 'brave', edge: 'edge', chrome: 'chrome' };

function openButton(label, url) {
  const b = el('button', 'open', label);
  b.type = 'button';
  b.addEventListener('click', () => openPage(url));
  return b;
}

function renderSessionSteps(browser) {
  const scheme = SCHEMES[browser]; // the other Chromium browsers: generic label
  $('sess-steps').replaceChildren(...SESSION_STEPS.map((s, i) => {
    const li = el('li');
    const box = el('div');
    box.append(el('div', 'r-title', `${i + 1}. ${t(s.title)}`), el('div', 'help', t(s.text)));
    const row = el('div', 'sess-links');
    for (const [label, url] of s.links || []) row.append(openButton(t(label), url));
    if (s.page) row.append(openButton(scheme ? t('centerOpenPage', [`${scheme}://${s.page}`]) : t('centerOpenSettings'), `chrome://${s.page}`));
    if (row.childElementCount) box.append(row);
    li.append(box);
    return li;
  }));
}

function showGuide(browser) {
  renderSessionSteps(browser);
  const g = GUIDES[browser];
  for (const b of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('#browser-pick button'))) b.setAttribute('aria-selected', String(b.dataset.browser === browser));
  $('dns-steps').replaceChildren(...g.dnsSteps.map((k) => el('li', '', t(k, g.dnsPage ? [g.dnsPage] : undefined))));
  $('dns-open').textContent = g.dnsLabel ? t(g.dnsLabel) : t('centerOpenPage', [g.dnsPage]);
  $('dns-open').onclick = () => openPage(g.dnsOpen);
  $('recs').replaceChildren(...g.recs.map((r) => {
    const li = el('li');
    const box = el('div');
    box.append(el('div', 'r-title', t(r.title)), el('div', 'help', t(r.text, r.page ? [r.page] : undefined)));
    if (r.open) {
      const b = el('button', 'open', r.label ? t(r.label) : t('centerOpenPage', [r.page]));
      b.type = 'button';
      b.addEventListener('click', () => openPage(r.open));
      box.append(b);
    }
    li.append(box);
    return li;
  }));
}

async function detectBrowser() {
  let isBrave = false;
  try {
    isBrave = !!(navigator.brave && (await navigator.brave.isBrave()));
  } catch (_) { /* not Brave */ }
  const brands = (navigator.userAgentData && navigator.userAgentData.brands) || [];
  return detectFrom({ isBrave, brands, ua: navigator.userAgent });
}
function check(state, ok, okKey, warnKey) {
  const li = el('li', state);
  li.append(el('span', 'mark', state === 'ok' ? '✓' : state === 'warn' ? '!' : 'i'), el('span', '', t(ok ? okKey : warnKey)));
  return li;
}

// The status follows the settings page's state (same source of truth as the other tabs).
function renderStatus(s) {
  const tg = s.toggles || {};
  const malware = ['clickfix', 'fakeUpdate', 'protocols', 'techScam'].every((k) => tg[k]) && s.downloadAsk !== 'never';
  const lists = tg.listMalware && tg.listAds;
  $('checks').replaceChildren(
    check(lists ? 'ok' : 'warn', lists, 'centerListsOn', 'centerListsOff'),
    check(malware ? 'ok' : 'warn', malware, 'centerMalwareOn', 'centerMalwareOff'),
    check(tg.phishing ? 'ok' : 'warn', tg.phishing, 'centerPhishingOn', 'centerPhishingOff'),
    check(tg.httpsUpgrade ? 'ok' : 'warn', tg.httpsUpgrade, 'centerHttpsOn', 'centerHttpsOff'),
    check('info', !!(s.pin && s.pin.set), 'centerPinOn', 'centerPinOff'),
    check('info', true, 'centerDnsUnknown', 'centerDnsUnknown'),
  );
  // The OakShield protections against session theft, with a way to the switches if one is off.
  const ask = s.downloadAsk !== 'never';
  $('sess-checks').replaceChildren(
    check(tg.phishing ? 'ok' : 'warn', tg.phishing, 'sessCheckPhishingOn', 'sessCheckPhishingOff'),
    check(ask ? 'ok' : 'warn', ask, 'sessCheckAskOn', 'sessCheckAskOff'),
    check(tg.clickfix ? 'ok' : 'warn', tg.clickfix, 'sessCheckClickfixOn', 'sessCheckClickfixOff'),
  );
  $('sess-off').hidden = !!(tg.phishing && ask && tg.clickfix);
}

for (const b of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('#browser-pick button'))) b.addEventListener('click', () => showGuide(b.dataset.browser));
let copiedTimer = null;
for (const b of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('#center button.copy'))) {
  b.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($(b.dataset.copy).textContent);
      $('copied').textContent = t('centerCopied');
      $('copied').hidden = false;
      clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => { $('copied').hidden = true; }, 2000);
    } catch (_) { /* select-all on the code box still works */ }
  });
}

detectBrowser().then(({ guide, name }) => {
  $('detected').textContent = name ? t('centerDetected', [name]) : t('centerNotDetected');
  showGuide(guide);
});
addRenderer(renderStatus);
