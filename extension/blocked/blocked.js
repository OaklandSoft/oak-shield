// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — warning page shown instead of a site on a block list. The blocked address comes from
// the background (never from this page's URL), and the page refuses to work inside a frame.
import { withPin } from '../ui/pin.js';
import { REPORT_DANGEROUS, mistakeReport, openOakReport, openReport, reportDomain } from '../ui/report.js';

// Elements by id: each page knows which kind of element each id is (input, button…).
const $ = (/** @type {string} */ id) => /** @type {any} */ (document.getElementById(id));
const t = (key, subs) => chrome.i18n.getMessage(key, subs) || key;

async function rawSend(msg) {
  const res = await chrome.runtime.sendMessage(msg);
  if (!res || res.error) throw new Error(res && res.error ? res.error : 'no response');
  return res;
}
const send = withPin(rawSend); // with a PIN set, "Continue" and "Unblock" ask for it

async function goBack(steps) {
  if (history.length > steps) { history.go(-steps); return; }
  // Opened in a new tab: nothing to go back to, so close this tab.
  const tab = await chrome.tabs.getCurrent();
  if (tab) chrome.tabs.remove(tab.id);
}

async function main() {
  if (window.top !== window) return; // never inside a frame (no clickjacking of "Continue")
  document.documentElement.lang = chrome.i18n.getUILanguage();
  const param = new URLSearchParams(location.search).get('list');
  const list = ['ads', 'https', 'user'].includes(param) ? param : 'malware';
  const info = await send({ type: 'oak:blockedInfo' }).catch(() => ({}));
  const kind = info.list || list;
  // Text per kind: malware/phishing list, ad list, or (phase 6) a site without a secure version.
  const K = {
    malware: { title: 'blockedMalwareTitle', lead: 'blockedLead', why: 'blockedMalwareWhy', go: 'blockedContinue', note: 'blockedNote' },
    ads: { title: 'blockedAdsTitle', lead: 'blockedLead', why: 'blockedAdsWhy', go: 'blockedContinue', note: 'blockedNote' },
    https: { title: 'blockedHttpsTitle', lead: 'blockedHttpsLead', why: 'blockedHttpsWhy', go: 'blockedHttpsContinue', note: 'blockedHttpsNote' },
    user: { title: 'blockedUserTitle', lead: 'blockedUserLead', why: 'blockedUserWhy', go: 'blockedUserUnblock', note: 'blockedUserNote' },
  }[kind] || {};

  document.title = t(K.title) + ' – OakShield';
  // Colour by severity: red for malware/phishing, amber for ads and no-https, neutral for the own list.
  document.body.dataset.sev = kind === 'malware' ? 'danger' : kind === 'user' ? 'neutral' : 'warn';
  $('title').textContent = t(K.title);
  $('lead').textContent = info.host ? t(K.lead, [info.host]) : t('blockedLeadUnknown');
  $('url').textContent = info.url || '';
  $('url').hidden = !info.url;
  $('why').textContent = t(K.why);
  $('back').textContent = t('blockedBack');
  $('continue').textContent = t(K.go);
  $('continue').hidden = !info.url;
  $('note').textContent = t(K.note);
  setupReport(kind, info.src || '', info.url || '');
  $('box').hidden = false;

  // After a failed secure load the previous history entry is the browser's error page: skip it.
  $('back').addEventListener('click', () => goBack(kind === 'https' ? 2 : 1).catch(() => {}));
  $('continue').addEventListener('click', async () => {
    if (kind === 'malware' && !confirm(t('blockedConfirm', [info.host]))) return;
    try {
      await send({ type: kind === 'user' ? 'oak:blockedUnblockUser' : 'oak:blockedContinue' });
    } catch (e) {
      if (e && e.cancelled) return;
      $('error').textContent = t('errorGeneric');
      $('error').hidden = false;
    }
  });
  $('back').focus();
}

// "Is this a mistake?" goes to whoever maintains the list that blocked the site (`src`); on the
// user's own list, "Report it" goes to Google Safe Browsing. The address is copied for the form;
// nothing is sent by OakShield. A site blocked by OakShield's own review opens OakShield's form with
// only the site's name already written.
function setupReport(kind, src, address) {
  const mistake = kind === 'malware' || kind === 'ads' ? mistakeReport(kind, src) : null;
  const target = kind === 'user' ? { label: 'reportItGoogle', url: REPORT_DANGEROUS[0].url, lead: 'reportUserLead' }
    : mistake ? { ...mistake, lead: 'reportMistakeLead' } : null;
  if (!target || !address) return;
  const domain = target.oak ? reportDomain(address) : '';
  if (target.oak && !domain) return;
  $('report-lead').textContent = t(target.lead) + ' ';
  $('report-link').textContent = t(target.label);
  $('report').hidden = false;
  $('report-link').addEventListener('click', async () => {
    let status;
    if (target.oak) {
      await openOakReport('safe', domain).catch(() => {});
      status = 'reportPrefilled';
    } else {
      const copied = await openReport(target.url, address).catch(() => false);
      status = copied ? 'reportCopied' : 'reportOpened';
    }
    $('report-status').textContent = t(status);
    $('report-status').hidden = false;
  });
}

main();
