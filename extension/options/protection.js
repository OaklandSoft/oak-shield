// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — "Protection" section of the settings page: on/off switches grouped by feature.
// Each group may add its own extra content (counts, lists of exceptions…).
import { addRenderer, change, send, el, t, showError, siteKeyFrom } from './options.js';

// Display names of the list sources (ids from scripts/build-lists.mjs).
const SOURCE_NAMES = {
  'phishing-database': 'Phishing.Database', phishdestroy: 'PhishDestroy', 'shadowwhisperer-malware': 'ShadowWhisperer',
  'easylist-popup': 'EasyList', certpl: 'CERT Polska',
};
// Domains reported by users and reviewed by hand (scripts/list-review.json, "reported").
const sourceName = (s) => (s === 'oakshield-review' ? t('sourceOakShieldReview') : SOURCE_NAMES[s] || s);

// Same language as the extension's texts (the locale its messages come from).
const locale = () => (chrome.i18n.getMessage('@@ui_locale') || 'en').replace('_', '-');

function formatDate(value, withTime) {
  // A bundled list has a day ("2026-12-11"), a downloaded one a moment.
  const d = typeof value === 'number' ? new Date(value) : new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + 'T12:00:00' : value);
  if (Number.isNaN(d.getTime())) return String(value);
  /** @type {Intl.DateTimeFormatOptions} */
  const opts = { day: 'numeric', month: 'long', year: 'numeric' };
  if (withTime) Object.assign(opts, { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleString(locale(), opts);
}

// "375,558 domains · Sources: Phishing.Database · Updated on 11 December 2026" (no age is shown).
function listCount(state, id) {
  const m = state.lists && state.lists.lists && state.lists.lists[id];
  if (!m) return '';
  const sources = (m.sources || []).map(sourceName).join(', ');
  return t('optListCount', [m.domains.toLocaleString(locale()), sources, formatDate(m.date, m.from === 'download')]);
}

// ---- daily updates: last check, "Check for updates now" and its live progress ----------------
const ERROR_TEXT = { network: 'optListErrNetwork', http: 'optListErrServer', signature: 'optListErrSignature', integrity: 'optListErrIntegrity' };
const errorText = (code) => t(ERROR_TEXT[code] || 'optListErrOther');

function lastCheckInfo(state) {
  const l = state.lists || {};
  if (!l.lastCheck) return t('optListNeverChecked');
  if (l.lastError) return t('optListLastFailed', [formatDate(l.lastCheck, true), errorText(l.lastError)]);
  return t('optListLastCheck', [formatDate(l.lastCheck, true)]);
}

const RUNNING = new Set(['checking', 'downloading', 'verifying', 'applying']);
// Built once and moved into each new rendering, so a running update keeps its progress bar.
let updateUi = null;

function formatBytes(n) {
  const mb = n >= 1024 * 1024;
  return new Intl.NumberFormat(locale(), { style: 'unit', unit: mb ? 'megabyte' : 'kilobyte', maximumFractionDigits: mb ? 1 : 0 })
    .format(n / (mb ? 1024 * 1024 : 1024));
}

function showProgress(p) {
  const { button, bar, text } = updateUi;
  const running = RUNNING.has(p.phase);
  button.disabled = running;
  bar.hidden = !running && p.phase !== 'done';
  text.className = 'progress-text' + (p.phase === 'error' ? ' failed' : p.phase === 'done' ? ' ok' : '');
  if (p.phase === 'downloading' && p.total > 0) {
    bar.max = p.total;
    bar.value = Math.min(p.done, p.total);
  } else if (p.phase === 'done') {
    bar.max = 1;
    bar.value = 1;
  } else {
    bar.removeAttribute('value'); // moving bar: no amount to show yet
  }
  const n = (v) => Number(v || 0).toLocaleString(locale());
  text.textContent =
    p.phase === 'checking' ? t('optListChecking')
      : p.phase === 'downloading' ? t('optListDownloading', [formatBytes(p.done || 0), formatBytes(p.total || 0)])
        : p.phase === 'verifying' ? t('optListVerifying')
          : p.phase === 'applying' ? t('optListApplying')
            : p.phase === 'done' ? (p.upToDate ? t('optListUpToDate') : t('optListUpdated', [n(p.added), n(p.removed)]))
              : p.phase === 'error' ? t('optListUpdateFailed', [errorText(p.code)])
                : '';
}

function renderUpdates(box, state) {
  if (!updateUi) {
    const wrap = el('div', { class: 'list-update', id: 'list-update' });
    const button = el('button', { type: 'button', id: 'list-check' }, t('optListCheckNow'));
    const bar = el('progress', { id: 'list-progress' });
    const text = el('span', { id: 'list-progress-text', class: 'progress-text', role: 'status', 'aria-live': 'polite' });
    bar.hidden = true;
    button.addEventListener('click', async () => {
      showProgress({ phase: 'checking' });
      try { await send({ type: 'oak:checkLists' }); } catch (e) { showError(e); showProgress({ phase: 'idle' }); }
    });
    wrap.append(button, bar, text);
    updateUi = { wrap, button, bar, text };
    chrome.runtime.onMessage.addListener((msg, sender) => {
      if (sender.id === chrome.runtime.id && !sender.tab && msg && msg.type === 'oak:listProgress' && msg.progress) showProgress(msg.progress);
    });
    // An update already running when the page opened.
    const p = state.lists && state.lists.progress;
    if (p && RUNNING.has(p.phase)) showProgress(p);
  }
  box.replaceChildren(updateUi.wrap);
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

// Shown right under the HTTPS switch, and only while it is on: these are its exceptions.
function httpsExceptionsBox(state) {
  const box = el('div', { class: 'sub', id: 'https-exceptions' });
  box.hidden = !state.toggles.httpsUpgrade;
  renderHttpsExceptions(box, state);
  return box;
}

function renderHttpsExceptions(box, state) {
  box.replaceChildren(el('h4', {}, t('optHttpsExceptions')), el('p', { class: 'help' }, t('optHttpsExceptionsHelp')));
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

// "Check" under the WebRTC switch: shows, in plain words, what a website can see right now.
function renderWebRtcCheck() {
  const wrap = el('div', { class: 'list-update', id: 'webrtc-check' });
  const button = el('button', { type: 'button', id: 'webrtc-check-button' }, t('optWebrtcCheck'));
  const text = el('span', { id: 'webrtc-check-result', class: 'progress-text', role: 'status', 'aria-live': 'polite' });
  button.addEventListener('click', async () => {
    button.disabled = true;
    text.className = 'progress-text';
    text.textContent = t('optWebrtcChecking');
    let r = { status: 'error' };
    try { r = await send({ type: 'oak:checkWebRtc' }); } catch (_) { r = { status: 'error' }; }
    button.disabled = false;
    const host = r.host || '';
    // Protected while OakShield's switch is off: the browser's own setting (Brave has one) or another
    // extension does it. Said so, or the switch would look useless.
    const webrtcSwitch = /** @type {HTMLInputElement | null} */ (document.getElementById('tg-webrtc'));
    const switchOn = !!(webrtcSwitch && webrtcSwitch.checked);
    if (r.status === 'protected') { text.className = 'progress-text ok'; text.textContent = t(switchOn ? 'optWebrtcProtected' : 'optWebrtcProtectedByBrowser', [host]); }
    else if (r.status === 'hidden') { text.className = 'progress-text failed'; text.textContent = r.count === 1 ? t('optWebrtcHiddenOne', [host]) : t('optWebrtcHidden', [String(r.count), host]); }
    else if (r.status === 'exposed') { text.className = 'progress-text failed'; text.textContent = t('optWebrtcExposed', [r.addresses.join(', '), host]); }
    else if (r.status === 'no-tab') text.textContent = t('optWebrtcNoTab');
    else text.textContent = t('optWebrtcCheckFailed');
  });
  wrap.append(button, text);
  return wrap;
}

function webrtcInfo(state) {
  const c = state.webrtcState && state.webrtcState.control;
  return c === 'controlled_by_other_extensions' || c === 'not_controllable' ? t('optWebrtcOther') : '';
}

// Each switch: a plain title, one short line (short), the details folded under "More details"
// (help) and, when it applies, a "Recommended" badge (rec: 'on' or 'vpn').
export const GROUPS = [
  {
    id: 'lists', title: 'optListsTitle', help: 'optListsHelp',
    toggles: [
      { key: 'listMalware', title: 'optListMalware', short: 'optListMalwareShort', help: 'optListMalwareHelp', rec: 'on', info: (state) => listCount(state, 'malware') },
      { key: 'listAds', title: 'optListAds', short: 'optListAdsShort', help: 'optListAdsHelp', rec: 'on', info: (state) => listCount(state, 'ads') },
      { key: 'listAutoUpdate', title: 'optListAuto', short: 'optListAutoShort', help: 'optListAutoHelp', rec: 'on', info: lastCheckInfo },
    ],
    extra: (box, state) => {
      const updates = el('div');
      const own = el('div');
      const exceptions = el('div');
      box.append(updates, own, exceptions);
      renderUpdates(updates, state);
      renderUserBlocked(own, state);
      renderExceptions(exceptions);
    },
  },
  {
    id: 'malware', title: 'optMalwareTitle', help: 'optMalwareHelp',
    toggles: [
      { key: 'clickfix', title: 'optClickfix', short: 'optClickfixShort', help: 'optClickfixHelp', rec: 'on' },
      { choice: 'downloadAsk', title: 'optDownloadAsk', short: 'optDownloadAskShort', help: 'optDownloadAskHelp',
        options: [['programs', 'optDownloadAskPrograms', 'optDownloadAskProgramsHelp', 'on'], ['all', 'optDownloadAskAll', 'optDownloadAskAllHelp'],
          ['never', 'optDownloadAskNever', 'optDownloadAskNeverHelp']] },
      { key: 'fakeUpdate', title: 'optFakeUpdate', short: 'optFakeUpdateShort', help: 'optFakeUpdateHelp', rec: 'on' },
      { key: 'protocols', title: 'optProtocols', short: 'optProtocolsShort', help: 'optProtocolsHelp', rec: 'on' },
      { key: 'techScam', title: 'optTechScam', short: 'optTechScamShort', help: 'optTechScamHelp', rec: 'on' },
      { key: 'blockPush', title: 'optBlockPush', short: 'optBlockPushShort', help: 'optBlockPushHelp', rec: 'on' },
    ],
    extra: (box, state) => renderPushAllowed(box, state),
  },
  {
    id: 'phishing', title: 'optPhishingTitle', help: 'optPhishingHelp',
    toggles: [{ key: 'phishing', title: 'optPhishing', short: 'optPhishingShort', help: 'optPhishingToggleHelp', rec: 'on' }],
    extra: (box, state) => renderTrusted(box, state),
  },
  {
    id: 'cleanup', title: 'optCleanupTitle', help: 'optCleanupHelp',
    toggles: [{ key: 'cosmetic', title: 'optCosmetic', short: 'optCosmeticShort', help: 'optCosmeticHelp', rec: 'on' }],
    extra: (box, state) => renderAutoOverlay(box, state),
  },
  {
    id: 'network', title: 'optNetworkTitle', help: 'optNetworkHelp',
    toggles: [
      { key: 'httpsUpgrade', title: 'optHttps', short: 'optHttpsShort', help: 'optHttpsHelp', rec: 'on', after: httpsExceptionsBox },
      { key: 'webrtc', title: 'optWebrtc', short: 'optWebrtcShort', help: 'optWebrtcHelp', rec: 'vpn', permission: 'privacy', info: webrtcInfo, after: renderWebRtcCheck },
    ],
  },
];

const REC_TEXT = { on: 'optRecommended', vpn: 'optRecommendedVpn' };

// One question with several answers (radio buttons), e.g. "Ask before downloading".
function choiceRow(def, state) {
  const box = el('fieldset', { class: 'choice', id: 'ch-' + def.choice });
  box.append(el('legend', { class: 't-title' }, t(def.title)), el('div', { class: 't-help' }, t(def.short)));
  for (const [value, title, help, rec] of def.options) {
    const id = 'ch-' + def.choice + '-' + value;
    const row = el('div', { class: 'toggle' });
    const input = el('input', { type: 'radio', name: def.choice, id, value });
    input.checked = state[def.choice] === value;
    input.addEventListener('change', () => { if (input.checked) change({ type: 'oak:setDownloadAsk', value }, t('optSaved')); });
    const label = el('label', { for: id });
    const name = el('div', { class: 't-title' }, t(title));
    if (rec) name.append(el('span', { class: 'rec' }, t(REC_TEXT[rec])));
    label.append(name, el('div', { class: 't-help' }, t(help)));
    row.append(input, label);
    box.append(row);
  }
  const details = el('details', { class: 't-more', 'data-key': def.choice });
  details.append(el('summary', {}, t('moreDetails')), el('div', { class: 't-help' }, t(def.help)));
  box.append(details);
  return box;
}

function toggleRow(def, state) {
  const id = 'tg-' + def.key;
  const row = el('div', { class: 'toggle' });
  const input = el('input', { type: 'checkbox', id });
  input.checked = !!state.toggles[def.key] && (!def.permission || !!(state.webrtcState && state.webrtcState.permission));
  input.addEventListener('change', () => {
    if (def.permission) changeWithPermission(def, input);
    else change({ type: 'oak:setToggle', key: def.key, value: input.checked }, t('optSaved'));
  });
  // The label holds what a click on it should switch; "More details" sits outside it, so opening
  // the details never flips the switch.
  const body = el('div', { class: 't-body' });
  const label = el('label', { for: id });
  const title = el('div', { class: 't-title' }, t(def.title));
  if (def.rec) title.append(el('span', { class: 'rec' }, t(REC_TEXT[def.rec])));
  label.append(title, el('div', { class: 't-help' }, t(def.short)));
  const details = el('details', { class: 't-more', 'data-key': def.key });
  details.append(el('summary', {}, t('moreDetails')), el('div', { class: 't-help' }, t(def.help)));
  body.append(label, details);
  const info = def.info && def.info(state);
  if (info) body.append(el('div', { class: 't-help' }, info));
  row.append(input, body);
  return row;
}

function render(state) {
  const body = document.getElementById('protection-body');
  // Every change draws the section again: keep open the "More details" the user had opened.
  const open = new Set([...body.querySelectorAll('details[open]')].map((d) => /** @type {HTMLElement} */ (d).dataset.key));
  body.replaceChildren();
  for (const g of GROUPS) {
    const sec = el('div', { class: 'group', id: 'prot-' + g.id });
    sec.append(el('h3', {}, t(g.title)));
    if (g.help) sec.append(el('p', { class: 'help' }, t(g.help)));
    for (const def of g.toggles) {
      sec.append(def.choice ? choiceRow(def, state) : toggleRow(def, state));
      if (def.after) sec.append(def.after(state));
    }
    if (g.extra) {
      const box = el('div');
      sec.append(box);
      g.extra(box, state);
    }
    body.append(sec);
  }
  for (const d of body.querySelectorAll('details')) if (open.has(/** @type {HTMLElement} */ (d).dataset.key)) /** @type {HTMLDetailsElement} */ (d).open = true;
}

addRenderer(render);
