// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — "Ask before downloading" window: lists the downloads waiting for an answer
// (background/download-ask.js) and sends "Download" or "Cancel" for each. Closing it cancels them all.
const t = (key, subs) => chrome.i18n.getMessage(key, subs) || key;
const $ = (/** @type {string} */ id) => /** @type {any} */ (document.getElementById(id));

document.documentElement.lang = chrome.i18n.getUILanguage();
document.title = t('askWindowTitle');
for (const n of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('[data-i18n]'))) n.textContent = t(n.dataset.i18n);

async function send(msg) {
  const r = await chrome.runtime.sendMessage(msg);
  if (r && r.error) throw new Error(r.error);
  return r;
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function showNote(text) {
  $('note').textContent = text;
  $('note').hidden = !text;
}

async function answer(id, allow) {
  const r = await send({ type: 'oak:answerDownload', id, allow });
  if (allow && r && r.retry) showNote(t('askRetry'));
  else if (allow && r && r.again) showNote(t('askAgain'));
  await render();
}

function item(a) {
  const li = el('li', 'ask');
  li.append(el('div', 'file', a.file));
  li.append(el('div', 'meta', t('askFrom', [a.from || t('askFromUnknown')])));
  // The page's site, only when it is not the one the file comes from (the port does not count).
  const fromHost = String(a.from || '').replace(/:\d+$/, '');
  if (a.page && a.page !== fromHost && !fromHost.endsWith('.' + a.page)) li.append(el('div', 'meta', t('askPage', [a.page])));
  if (a.program) li.append(el('p', 'warn', t('askProgram')));
  if (!a.held) li.append(el('p', 'stopped', t('askStopped')));
  const acts = el('div', 'acts');
  const yes = el('button', 'primary', t('askAllow'));
  yes.type = 'button';
  yes.addEventListener('click', () => answer(a.id, true).catch(fail));
  const no = el('button', null, t('askDeny'));
  no.type = 'button';
  no.addEventListener('click', () => answer(a.id, false).catch(fail));
  acts.append(yes, no);
  li.append(acts);
  return li;
}

function fail(e) {
  showNote(t('errorGeneric'));
  console.error('OakShield:', e);
}

let shown = '';
async function render() {
  const { asks } = await send({ type: 'oak:getDownloadAsks' });
  const key = JSON.stringify(asks);
  if (key === shown) return; // nothing new: keep the focus where it is
  shown = key;
  if (!asks.length) {
    // Nothing left to answer: close, unless a note tells the user what to do next.
    if ($('note').hidden) { window.close(); return; }
    $('title').textContent = '';
    $('list').replaceChildren();
    $('all-row').hidden = true;
    $('close-row').hidden = false;
    return;
  }
  $('title').textContent = asks.length === 1 ? t('askTitle') : t('askTitleMany', [String(asks.length)]);
  $('list').replaceChildren(...asks.map(item));
  $('all-row').hidden = asks.length < 2;
  $('close-row').hidden = true;
  // "Cancel" of the newest question has the focus: Enter never downloads by accident.
  const cancels = $('list').querySelectorAll('.acts button:not(.primary)');
  if (cancels.length) cancels[cancels.length - 1].focus();
}

$('deny-all').addEventListener('click', async () => {
  const { asks } = await send({ type: 'oak:getDownloadAsks' });
  for (const a of asks) await send({ type: 'oak:answerDownload', id: a.id, allow: false });
  window.close();
});
$('close').addEventListener('click', () => window.close());
$('change').addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('options/options.html#protection') });
});
addEventListener('keydown', (e) => { if (e.key === 'Escape') window.close(); });

// The window takes the height of what it shows: short with one file, taller with several (up to most
// of the screen; past that the page scrolls). It stays inside the screen.
let fitting = false;
let refit = false;
async function fitWindow() {
  if (fitting) { refit = true; return; } // the content changed meanwhile: fit again after this one
  fitting = true;
  refit = false;
  try {
    const w = await chrome.windows.getCurrent();
    const frame = Math.max(0, window.outerHeight - window.innerHeight);
    const want = Math.ceil(document.body.getBoundingClientRect().height) + frame;
    const height = Math.min(Math.max(want, 200), Math.round(screen.availHeight * 0.85));
    if (typeof w.id !== 'number' || Math.abs(height - (w.height || 0)) <= 2) return;
    /** @type {chrome.windows.UpdateInfo} */
    const change = { height };
    const bottom = screen.availHeight + (/** @type {any} */ (screen).availTop || 0);
    if (Number.isInteger(w.top) && w.top + height > bottom) change.top = Math.max(0, bottom - height);
    await chrome.windows.update(w.id, change);
  } catch (_) { /* keep the size it has */ } finally {
    fitting = false;
  }
  if (refit) fitWindow();
}
new ResizeObserver(() => { fitWindow(); }).observe(document.body);

// New questions, or answers given elsewhere (a held download that the browser cancelled).
let timer = null;
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'session' || !changes.oakDownloadAsks) return;
  clearTimeout(timer);
  timer = setTimeout(() => render().catch(fail), 100);
});
render().catch(fail);
