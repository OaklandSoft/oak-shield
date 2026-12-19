// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — settings page. Every value shown comes from the background; every change goes back
// through it (it validates). User-provided text is inserted with textContent only.
import { withPin } from '../ui/pin.js';

// Elements by id: each page knows which kind of element each id is (input, button…).
const $ = (/** @type {string} */ id) => /** @type {any} */ (document.getElementById(id));
const t = (key, subs) => chrome.i18n.getMessage(key, subs) || key;
const { site } = globalThis.__oakShared;

document.documentElement.lang = chrome.i18n.getUILanguage();
document.title = 'OakShield – ' + t('optionsTitle');
for (const el of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('[data-i18n]'))) el.textContent = t(el.dataset.i18n);
$('add-site-input').placeholder = t('optAddSitePlaceholder');
$('site-filter').placeholder = t('optFilter');

// About: the version comes from the manifest, the privacy policy in the browser's language.
$('about-version').textContent = t('aboutVersion', [chrome.runtime.getManifest().version]);
if (/^es\b/i.test(chrome.i18n.getUILanguage())) {
  $('about-privacy').href = 'https://github.com/OaklandSoft/oak-shield/blob/main/PRIVACY.es.md';
}

const MODE_LABEL = { smart: 'modeSmart', strict: 'modeStrict', ask: 'modeAsk', off: 'modeOff' };
const MODE_HELP = { smart: 'helpSmart', strict: 'helpStrict', ask: 'helpAsk', off: 'helpOff' };

let state = null;
let statusTimer = null;

async function rawSend(msg) {
  const res = await chrome.runtime.sendMessage(msg);
  if (!res || res.error) throw new Error(res && res.error ? res.error : 'no response');
  return res;
}
// Changes ask for the PIN when one is set (phase 7).
const send = withPin(rawSend);

function showError(err) {
  if (err && err.cancelled) return; // PIN prompt cancelled
  $('status').hidden = true;
  $('error').textContent = t('errorGeneric') + (err && err.message ? ' (' + err.message + ')' : '');
  $('error').hidden = false;
}

function showStatus(text) {
  $('error').hidden = true;
  $('status').textContent = text;
  $('status').hidden = false;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { $('status').hidden = true; }, 5000);
}

// Runs a change, then reloads the state from the background (the single source of truth).
async function change(msg, okText) {
  try {
    const res = await send(msg);
    await refresh();
    if (okText) showStatus(okText);
    return res;
  } catch (e) {
    showError(e);
    await refresh().catch(() => {});
    return null;
  }
}

function el(tag, attrs = {}, text) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else n.setAttribute(k, v);
  }
  if (text != null) n.textContent = text;
  return n;
}

function modeSelect(value, onChange) {
  const sel = el('select');
  for (const m of ['smart', 'strict', 'ask', 'off']) {
    const o = el('option', { value: m }, t(MODE_LABEL[m]));
    if (m === value) o.selected = true;
    sel.append(o);
  }
  sel.addEventListener('change', () => onChange(sel.value));
  return sel;
}

// ---- rendering ------------------------------------------------------------------------------
function renderGeneral() {
  $('default-mode').value = state.defaultMode;
  $('default-mode-help').textContent = t(MODE_HELP[state.defaultMode]);
  $('notice-mode').value = state.noticeMode;
}

function renderSites() {
  const entries = Object.entries(state.siteModes).sort(([a], [b]) => a.localeCompare(b));
  const filter = $('site-filter').value.trim().toLowerCase();
  $('site-filter').hidden = entries.length < 8;
  $('site-table').hidden = entries.length === 0;
  $('sites-empty').hidden = entries.length > 0;
  const rows = $('site-rows');
  rows.replaceChildren();
  for (const [key, mode] of entries) {
    if (filter && !key.includes(filter)) continue;
    const tr = el('tr');
    const name = el('td', {}, key);
    const modeCell = el('td');
    modeCell.append(modeSelect(mode, (m) => change({ type: 'oak:setMode', site: key, mode: m })));
    const actions = el('td');
    const remove = el('button', { type: 'button', title: t('optRemoveSiteTitle') }, t('removeAllowed'));
    remove.addEventListener('click', () => change({ type: 'oak:clearSiteMode', site: key }));
    actions.append(remove);
    tr.append(name, modeCell, actions);
    rows.append(tr);
  }

  const muted = Object.keys(state.noticeMuted).sort();
  const list = $('muted-list');
  list.replaceChildren();
  $('muted-empty').hidden = muted.length > 0;
  for (const key of muted) {
    const li = el('li');
    const btn = el('button', { type: 'button', class: 'linkish' }, t('unmute'));
    btn.addEventListener('click', () => change({ type: 'oak:setMuted', site: key, muted: false }));
    li.append(el('span', {}, key), btn);
    list.append(li);
  }
}

function renderDestinations() {
  const groups = $('dest-groups');
  groups.replaceChildren();
  const entries = Object.entries(state.allowedDestinations).filter(([, l]) => l.length).sort(([a], [b]) => a.localeCompare(b));
  $('dest-empty').hidden = entries.length > 0;
  for (const [key, list] of entries) {
    const g = el('div', { class: 'group' });
    g.append(el('div', { class: 'group-title' }, t('optOnSite', [key])));
    const ul = el('ul', { class: 'chips' });
    for (const dest of list) {
      const li = el('li');
      const x = el('button', { type: 'button', title: t('removeAllowed'), 'aria-label': t('removeAllowed') + ' ' + dest }, '✕');
      x.addEventListener('click', () => change({ type: 'oak:removeAllowed', site: key, dest }));
      li.append(el('span', {}, dest), x);
      ul.append(li);
    }
    g.append(ul);
    groups.append(g);
  }
}

function renderFiles() {
  const s = $('file-status');
  s.textContent = t(state.fileAccess ? 'optFilesOn' : 'optFilesOff');
  s.className = 'state ' + (state.fileAccess ? 'on' : 'off');
  $('file-howto').hidden = state.fileAccess;
}

function render() {
  $('version').textContent = 'v' + state.version;
  renderGeneral();
  renderSites();
  renderDestinations();
  renderFiles();
  for (const fn of extraRenderers) fn(state);
}

// Later sections (protection switches, PIN…) register here.
const extraRenderers = [];

async function refresh() {
  state = await send({ type: 'oak:getOptions' });
  render();
}

// ---- events ---------------------------------------------------------------------------------
$('default-mode').addEventListener('change', (e) =>
  change({ type: 'oak:setDefaultMode', mode: e.target.value }, t('optSaved')));
$('notice-mode').addEventListener('change', (e) =>
  change({ type: 'oak:setNoticeMode', noticeMode: e.target.value }, t('optSaved')));
$('site-filter').addEventListener('input', renderSites);

// "www.Example.com", "https://example.com/page" or "example.com" -> "example.com"
export function siteKeyFromInput(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  const url = /^[a-z][a-z0-9+.-]*:\/\//.test(s) ? s : 'https://' + s;
  if (!site.isWebUrl(url)) return '';
  return site.siteOf(url);
}

$('add-site').addEventListener('submit', async (e) => {
  e.preventDefault();
  const key = siteKeyFromInput($('add-site-input').value);
  if (!key) { showError(new Error(t('optInvalidSite'))); return; }
  const mode = $('add-site-mode').value;
  if (mode === state.defaultMode) {
    // Same as the default: nothing to store, say so instead of silently doing nothing.
    showStatus(t('optSameAsDefault', [key, t(MODE_LABEL[mode])]));
    return;
  }
  const ok = await change({ type: 'oak:setMode', site: key, mode }, t('optSiteAdded', [key]));
  if (ok) $('add-site-input').value = '';
});

$('open-details').addEventListener('click', () => {
  chrome.tabs.create({ url: 'chrome://extensions/?id=' + chrome.runtime.id });
});

$('export').addEventListener('click', async () => {
  try {
    const { backup } = await send({ type: 'oak:exportSettings' });
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const a = el('a', { href: URL.createObjectURL(blob), download: `oakshield-settings-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  } catch (e) {
    showError(e);
  }
});

$('import-file').addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { showError(new Error(t('optImportTooLarge'))); return; }
  if (!confirm(t('optImportConfirm'))) return;
  const text = await file.text();
  const res = await change({ type: 'oak:importSettings', text });
  if (res) showStatus(res.dropped ? t('optImportedDropped', [String(res.dropped)]) : t('optImported'));
});

$('reset').addEventListener('click', async () => {
  if (!confirm(t('optResetConfirm'))) return;
  await change({ type: 'oak:resetSettings' }, t('optResetDone'));
});

// Keep in sync if settings change elsewhere (toolbar popup, another options tab).
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local') refresh().catch(() => {});
});

export function addRenderer(fn) {
  extraRenderers.push(fn);
  if (state) fn(state);
}
export { send, change, showError, showStatus, el, t };
export const siteKeyFrom = (raw) => siteKeyFromInput(raw);

refresh().catch(showError);
