// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — "Protection" section of the settings page: on/off switches grouped by feature.
// Each group may add its own extra content (counts, lists of exceptions…).
import { addRenderer, change, send, el, t, showError, siteKeyFrom } from './options.js';

let listMeta = null;

// Display names of the sources in rules/meta.json (ids from scripts/build-lists.mjs).
const SOURCE_NAMES = {
  'phishing-database': 'Phishing.Database', phishdestroy: 'PhishDestroy', 'shadowwhisperer-malware': 'ShadowWhisperer',
  'easylist-popup': 'EasyList',
};

// "375,558 domains · Sources: Phishing.Database · Updated on 11 December 2026" (no age is shown).
function listCount(id) {
  const m = listMeta && listMeta.rulesets && listMeta.rulesets[id];
  if (!m) return '';
  const sources = (m.sources || []).map((s) => SOURCE_NAMES[s] || s).join(', ');
  // Same language as the extension's texts (the locale its messages come from).
  const locale = (chrome.i18n.getMessage('@@ui_locale') || 'en').replace('_', '-');
  let date = listMeta.generated;
  const d = new Date(listMeta.generated + 'T12:00:00');
  if (!Number.isNaN(d.getTime())) date = d.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
  return t('optListCount', [m.domains.toLocaleString(locale), sources, date]);
}

async function renderExceptions(box) {
  box.replaceChildren(el('h3', {}, t('optListExceptions')));
  let exceptions = [];
  try { ({ exceptions } = await send({ type: 'oak:getListExceptions' })); } catch (e) { showError(e); }
  if (!exceptions.length) { box.append(el('p', { class: 'empty' }, t('optNoExceptions'))); return; }
  const ul = el('ul', { class: 'chips' });
  for (const ex of exceptions) {
    const li = el('li');
    const b = el('button', { type: 'button', title: t('optRemoveException'), 'aria-label': t('optRemoveException') + ' ' + ex.host }, '✕');
    b.addEventListener('click', async () => {
      await change({ type: 'oak:removeListException', id: ex.id });
      renderExceptions(box);
    });
    li.append(el('span', {}, ex.host), b);
    ul.append(li);
  }
  box.append(ul);
}

// Sites the user blocked (popup "Block this site", or added here): same warning page as the lists.
function renderUserBlocked(box, state) {
  box.replaceChildren(el('h3', {}, t('optUserBlocked')), el('p', { class: 'help' }, t('optUserBlockedHelp')));
  const sites = Object.keys(state.userBlocked || {}).sort();
  if (!sites.length) box.append(el('p', { class: 'empty' }, t('optNoUserBlocked')));
  const ul = el('ul', { class: 'chips', id: 'user-blocked-list' });
  for (const key of sites) {
    const li = el('li');
    const b = el('button', { type: 'button', title: t('optUnblockSite'), 'aria-label': t('optUnblockSite') + ' ' + key }, '✕');
    b.addEventListener('click', () => change({ type: 'oak:setUserBlocked', site: key, on: false }));
    li.append(el('span', {}, key), b);
    ul.append(li);
  }
  if (sites.length) box.append(ul);
  const form = el('form', { class: 'add-row', id: 'user-block-add' });
  const input = el('input', { type: 'text', id: 'user-block-input', autocomplete: 'off', spellcheck: 'false', maxlength: '2048', placeholder: t('optBlockPlaceholder') });
  form.append(input, el('button', { type: 'submit', class: 'primary' }, t('optBlockAdd')));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const key = siteKeyFrom(input.value);
    if (!key) { showError(new Error(t('optInvalidSite'))); return; }
    change({ type: 'oak:setUserBlocked', site: key, on: true }, t('optSiteBlocked', [key]));
  });
  box.append(form);
}

function renderPushAllowed(box, state) {
  box.replaceChildren(el('h3', {}, t('optPushAllowed')));
  const sites = Object.keys(state.pushAllowed || {}).sort();
  if (!sites.length) box.append(el('p', { class: 'empty' }, t('optNoPushAllowed')));
  const ul = el('ul', { class: 'chips' });
  for (const key of sites) {
    const li = el('li');
    const b = el('button', { type: 'button', title: t('removeAllowed'), 'aria-label': t('removeAllowed') + ' ' + key }, '✕');
    b.addEventListener('click', () => change({ type: 'oak:setPushAllowed', site: key, allowed: false }));
    li.append(el('span', {}, key), b);
    ul.append(li);
  }
  if (sites.length) box.append(ul);
  const form = el('form', { class: 'add-row', id: 'push-add' });
  const input = el('input', { type: 'text', id: 'push-add-input', autocomplete: 'off', spellcheck: 'false', maxlength: '2048', placeholder: t('optPushAddPlaceholder') });
  const add = el('button', { type: 'submit', class: 'primary' }, t('optAdd'));
  form.append(input, add);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const key = siteKeyFrom(input.value);
    if (!key) { showError(new Error(t('optInvalidSite'))); return; }
    change({ type: 'oak:setPushAllowed', site: key, allowed: true }, t('optSiteAdded', [key]));
  });
  box.append(form);
}

function renderTrusted(box, state) {
  box.replaceChildren(el('h3', {}, t('optPhishingTrusted')));
  const sites = Object.keys(state.phishingTrusted || {}).sort();
  if (!sites.length) { box.append(el('p', { class: 'empty' }, t('optNoTrusted'))); return; }
  const ul = el('ul', { class: 'chips' });
  for (const key of sites) {
    const li = el('li');
    const b = el('button', { type: 'button', title: t('removeAllowed'), 'aria-label': t('removeAllowed') + ' ' + key }, '✕');
    b.addEventListener('click', () => change({ type: 'oak:setPhishingTrusted', site: key, trusted: false }));
    li.append(el('span', {}, key), b);
    ul.append(li);
  }
  box.append(ul);
}

function renderAutoOverlay(box, state) {
  box.replaceChildren(el('h3', {}, t('optAutoOverlaySites')));
  const sites = Object.keys(state.autoOverlay || {}).sort();
  if (!sites.length) box.append(el('p', { class: 'empty' }, t('optNoAutoOverlay')));
  const ul = el('ul', { class: 'chips' });
  for (const key of sites) {
    const li = el('li');
    const b = el('button', { type: 'button', title: t('removeAllowed'), 'aria-label': t('removeAllowed') + ' ' + key }, '✕');
    b.addEventListener('click', () => change({ type: 'oak:setAutoOverlay', site: key, on: false }));
    li.append(el('span', {}, key), b);
    ul.append(li);
  }
  if (sites.length) box.append(ul);
  const form = el('form', { class: 'add-row', id: 'auto-add' });
  const input = el('input', { type: 'text', id: 'auto-add-input', autocomplete: 'off', spellcheck: 'false', maxlength: '2048', placeholder: t('optPushAddPlaceholder') });
  form.append(input, el('button', { type: 'submit', class: 'primary' }, t('optAdd')));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const key = siteKeyFrom(input.value);
    if (!key) { showError(new Error(t('optInvalidSite'))); return; }
    change({ type: 'oak:setAutoOverlay', site: key, on: true }, t('optSiteAdded', [key]));
  });
  box.append(form);
}

function renderHttpsExceptions(box, state) {
  box.replaceChildren(el('h3', {}, t('optHttpsExceptions')));
  const permanent = Object.keys(state.httpsExceptions || {}).sort();
  const session = ((state.https && state.https.session) || []).filter((h) => !permanent.includes(h)).sort();
  if (!permanent.length && !session.length) box.append(el('p', { class: 'empty' }, t('optNoHttpsExceptions')));
  const ul = el('ul', { class: 'chips' });
  const chip = (label, msg, extra) => {
    const li = el('li');
    const b = el('button', { type: 'button', title: t('removeAllowed'), 'aria-label': t('removeAllowed') + ' ' + label }, '✕');
    b.addEventListener('click', () => change(msg));
    li.append(el('span', {}, label), ...(extra ? [el('small', {}, ' (' + extra + ')')] : []), b);
    ul.append(li);
  };
  for (const key of permanent) chip(key, { type: 'oak:setHttpsException', site: key, on: false });
  for (const host of session) chip(host, { type: 'oak:removeHttpsSession', host }, t('optHttpsSession'));
  if (permanent.length || session.length) box.append(ul);
  const form = el('form', { class: 'add-row', id: 'https-add' });
  const input = el('input', { type: 'text', id: 'https-add-input', autocomplete: 'off', spellcheck: 'false', maxlength: '2048', placeholder: t('optHttpsAddPlaceholder') });
  form.append(input, el('button', { type: 'submit', class: 'primary' }, t('optAdd')));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const key = siteKeyFrom(input.value);
    if (!key) { showError(new Error(t('optInvalidSite'))); return; }
    change({ type: 'oak:setHttpsException', site: key, on: true }, t('optSiteAdded', [key]));
  });
  box.append(form);
}

// WebRTC needs the optional "privacy" permission: asked when turning it on (this click is the
// user gesture the browser requires), dropped again after turning it off.
async function changeWithPermission(def, input) {
  const perm = { permissions: [def.permission] };
  if (input.checked) {
    let granted = false;
    try { granted = await chrome.permissions.request(perm); } catch (_) { granted = false; }
    if (!granted) { input.checked = false; showError(new Error(t('optPermissionDenied'))); return; }
    await change({ type: 'oak:setToggle', key: def.key, value: true }, t('optSaved'));
  } else {
    await change({ type: 'oak:setToggle', key: def.key, value: false }, t('optSaved'));
    chrome.permissions.remove(perm).catch(() => {});
  }
}

function webrtcInfo(state) {
  const c = state.webrtcState && state.webrtcState.control;
  return c === 'controlled_by_other_extensions' || c === 'not_controllable' ? t('optWebrtcOther') : '';
}

// Later phases append groups here.
export const GROUPS = [
  {
    id: 'lists', title: 'optListsTitle', help: 'optListsHelp',
    toggles: [
      { key: 'listMalware', title: 'optListMalware', help: 'optListMalwareHelp', info: () => listCount('malware') },
      { key: 'listAds', title: 'optListAds', help: 'optListAdsHelp', info: () => listCount('ads') },
    ],
    extra: (box, state) => {
      const own = el('div');
      const exceptions = el('div');
      box.append(own, exceptions);
      renderUserBlocked(own, state);
      renderExceptions(exceptions);
    },
  },
  {
    id: 'malware', title: 'optMalwareTitle', help: 'optMalwareHelp',
    toggles: [
      { key: 'clickfix', title: 'optClickfix', help: 'optClickfixHelp' },
      { key: 'downloads', title: 'optDownloads', help: 'optDownloadsHelp' },
      { key: 'fakeUpdate', title: 'optFakeUpdate', help: 'optFakeUpdateHelp' },
      { key: 'protocols', title: 'optProtocols', help: 'optProtocolsHelp' },
      { key: 'techScam', title: 'optTechScam', help: 'optTechScamHelp' },
      { key: 'blockPush', title: 'optBlockPush', help: 'optBlockPushHelp' },
    ],
    extra: (box, state) => renderPushAllowed(box, state),
  },
  {
    id: 'phishing', title: 'optPhishingTitle', help: 'optPhishingHelp',
    toggles: [{ key: 'phishing', title: 'optPhishing', help: 'optPhishingToggleHelp' }],
    extra: (box, state) => renderTrusted(box, state),
  },
  {
    id: 'cleanup', title: 'optCleanupTitle', help: 'optCleanupHelp',
    toggles: [{ key: 'cosmetic', title: 'optCosmetic', help: 'optCosmeticHelp' }],
    extra: (box, state) => renderAutoOverlay(box, state),
  },
  {
    id: 'network', title: 'optNetworkTitle', help: 'optNetworkHelp',
    toggles: [
      { key: 'httpsUpgrade', title: 'optHttps', help: 'optHttpsHelp' },
      { key: 'webrtc', title: 'optWebrtc', help: 'optWebrtcHelp', permission: 'privacy', info: webrtcInfo },
    ],
    extra: (box, state) => renderHttpsExceptions(box, state),
  },
];

function toggleRow(def, state) {
  const id = 'tg-' + def.key;
  const row = el('div', { class: 'toggle' });
  const input = el('input', { type: 'checkbox', id });
  input.checked = !!state.toggles[def.key] && (!def.permission || !!(state.webrtcState && state.webrtcState.permission));
  input.addEventListener('change', () => {
    if (def.permission) changeWithPermission(def, input);
    else change({ type: 'oak:setToggle', key: def.key, value: input.checked }, t('optSaved'));
  });
  const text = el('label', { for: id });
  text.append(el('div', { class: 't-title' }, t(def.title)), el('div', { class: 't-help' }, t(def.help)));
  const info = def.info && def.info(state);
  if (info) text.append(el('div', { class: 't-help' }, info));
  row.append(input, text);
  return row;
}

function render(state) {
  const body = document.getElementById('protection-body');
  body.replaceChildren();
  for (const g of GROUPS) {
    const sec = el('div', { class: 'group', id: 'prot-' + g.id });
    sec.append(el('h3', {}, t(g.title)));
    if (g.help) sec.append(el('p', { class: 'help' }, t(g.help)));
    for (const def of g.toggles) sec.append(toggleRow(def, state));
    if (g.extra) {
      const box = el('div');
      sec.append(box);
      g.extra(box, state);
    }
    body.append(sec);
  }
}

// List sizes come from the generated rules/meta.json; render once they are known.
fetch(chrome.runtime.getURL('rules/meta.json'))
  .then((r) => r.json()).then((m) => { listMeta = m; })
  .catch(() => {})
  .finally(() => addRenderer(render));
