// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — safe browsing center (phase 8): OakShield's own status plus step-by-step guides for
// the browser's secure DNS and protections. Extensions cannot read or change those browser
// settings, so this page only explains them and opens the right settings page.
const $ = (id) => document.getElementById(id);
const t = (key, subs) => chrome.i18n.getMessage(key, subs) || key;

document.documentElement.lang = chrome.i18n.getUILanguage();
document.title = t('centerTitle') + ' – OakShield';
for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
for (const b of document.querySelectorAll('button.copy')) b.textContent = t('centerCopy');

// Shown as brave:// / edge://; opened through chrome:// (both browsers accept it from extensions).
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

function showGuide(browser) {
  const g = GUIDES[browser];
  for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', String(b.dataset.browser === browser));
  $('dns-steps').replaceChildren(...g.dnsSteps.map((k) => el('li', '', t(k, [g.dnsPage]))));
  $('dns-open').textContent = t('centerOpenPage', [g.dnsPage]);
  $('dns-open').onclick = () => openPage(g.dnsOpen);
  $('recs').replaceChildren(...g.recs.map((r) => {
    const li = el('li');
    const box = el('div');
    box.append(el('div', 'r-title', t(r.title)), el('div', 'help', t(r.text, r.page ? [r.page] : undefined)));
    if (r.open) {
      const b = el('button', 'open', t('centerOpenPage', [r.page]));
      b.type = 'button';
      b.addEventListener('click', () => openPage(r.open));
      box.append(b);
    }
    li.append(box);
    return li;
  }));
}

async function detectBrowser() {
  try {
    if (navigator.brave && (await navigator.brave.isBrave())) return 'brave';
  } catch (_) { /* not Brave */ }
  const brands = (navigator.userAgentData && navigator.userAgentData.brands) || [];
  if (brands.some((b) => /Edge/i.test(b.brand)) || /\bEdg\//.test(navigator.userAgent)) return 'edge';
  return '';
}

function check(state, ok, okKey, warnKey) {
  const li = el('li', state);
  li.append(el('span', 'mark', state === 'ok' ? '✓' : state === 'warn' ? '!' : 'i'), el('span', '', t(ok ? okKey : warnKey)));
  return li;
}

async function renderStatus() {
  let s;
  try {
    s = await chrome.runtime.sendMessage({ type: 'oak:getOptions' });
  } catch (_) { return; }
  if (!s || s.error) return;
  const tg = s.toggles || {};
  const malware = ['clickfix', 'downloads', 'fakeUpdate', 'protocols', 'techScam'].every((k) => tg[k]);
  const lists = tg.listMalware && tg.listAds;
  $('checks').replaceChildren(
    check(lists ? 'ok' : 'warn', lists, 'centerListsOn', 'centerListsOff'),
    check(malware ? 'ok' : 'warn', malware, 'centerMalwareOn', 'centerMalwareOff'),
    check(tg.phishing ? 'ok' : 'warn', tg.phishing, 'centerPhishingOn', 'centerPhishingOff'),
    check(tg.httpsUpgrade ? 'ok' : 'warn', tg.httpsUpgrade, 'centerHttpsOn', 'centerHttpsOff'),
    check('info', !!(s.pin && s.pin.set), 'centerPinOn', 'centerPinOff'),
    check('info', true, 'centerDnsUnknown', 'centerDnsUnknown'),
  );
}

$('open-settings').addEventListener('click', (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});
for (const b of document.querySelectorAll('.tabs button')) b.addEventListener('click', () => showGuide(b.dataset.browser));
for (const b of document.querySelectorAll('button.copy')) {
  b.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($(b.dataset.copy).textContent);
      $('copied').textContent = t('centerCopied');
      $('copied').hidden = false;
      setTimeout(() => { $('copied').hidden = true; }, 2000);
    } catch (_) { /* select-all on the code box still works */ }
  });
}

detectBrowser().then((b) => {
  $('detected').textContent = b ? t('centerDetected', [b === 'brave' ? 'Brave' : 'Microsoft Edge']) : t('centerNotDetected');
  showGuide(b || 'brave');
});
renderStatus();
