// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — toolbar popup. All page-derived text is inserted with textContent (never as HTML).
import { withPin } from '../ui/pin.js';
import { REPORT_DANGEROUS, openOakReport, openReport, reportDomain } from '../ui/report.js';

// Elements by id: each page knows which kind of element each id is (input, button…).
const $ = (/** @type {string} */ id) => /** @type {any} */ (document.getElementById(id));
const t = (key) => chrome.i18n.getMessage(key) || key;

document.documentElement.lang = chrome.i18n.getUILanguage();
for (const el of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('[data-i18n]'))) el.textContent = t(el.dataset.i18n);

$('open-options').title = t('openSettings');
$('open-options').setAttribute('aria-label', t('openSettings'));
$('open-options').addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
  window.close();
});

async function rawSend(msg) {
  const res = await chrome.runtime.sendMessage(msg);
  if (!res || res.error) throw new Error(res && res.error ? res.error : 'no response');
  return res;
}
// Changes ask for the PIN when one is set (phase 7).
const send = withPin(rawSend);
// Cancelling the PIN prompt is not an error.
function fail(e) {
  if (!(e && e.cancelled)) $('error').hidden = false;
}

function reasonLabel(reason) {
  const key = 'reason_' + String(reason).replace(/[^a-z0-9]+/gi, '_');
  return chrome.i18n.getMessage(key) || t('reason_other');
}

function shortUrl(url) {
  try {
    const u = new URL(url);
    return u.host + (u.pathname === '/' ? '' : u.pathname);
  } catch (_) {
    return url;
  }
}

function renderMode(mode) {
  // The header logo takes the colour of this site's mode, like the toolbar icon.
  if (['smart', 'strict', 'ask', 'off'].includes(mode)) $('brand-logo').src = `../icons/state/${mode}-64.png`;
  for (const b of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('#modes button'))) {
    b.setAttribute('aria-checked', String(b.dataset.mode === mode));
  }
  $('help').textContent = t({ smart: 'helpSmart', strict: 'helpStrict', ask: 'helpAsk', off: 'helpOff' }[mode]);
}

function renderLog(tabId, state) {
  $('count').textContent = String(state.count);
  const list = $('log');
  list.replaceChildren();
  $('empty').hidden = state.log.length > 0;
  state.log.forEach((entry) => {
    const li = document.createElement('li');
    const info = document.createElement('div');
    info.className = 'info';
    const url = document.createElement('div');
    url.className = 'url';
    url.textContent = entry.file || shortUrl(entry.url);
    url.title = entry.url;
    const reason = document.createElement('div');
    reason.className = 'reason';
    reason.textContent = reasonLabel(entry.reason);
    info.append(url, reason);
    li.append(info);
    if (/^https?:\/\//i.test(entry.url) && ['popup', 'redirect', 'download'].includes(entry.kind || 'popup')) {
      const open = document.createElement('button');
      open.type = 'button';
      open.textContent = t(entry.kind === 'download' ? 'downloadOnce' : 'openOnce');
      open.title = t(entry.kind === 'download' ? 'downloadOnceTitle' : 'openOnceTitle');
      open.addEventListener('click', async () => {
        try {
          await send({ type: 'oak:allowOnce', tabId, id: entry.id });
          window.close();
        } catch (e) {
          fail(e);
        }
      });
      li.append(open);
    }
    list.append(li);
  });
}

const MODE_LABEL = { smart: 'modeSmart', strict: 'modeStrict', ask: 'modeAsk', off: 'modeOff' };

// "Default: Smart · Use Ask on all sites" — shown when this site's mode differs from the default.
function renderDefault(state) {
  const row = $('default-row');
  row.hidden = state.mode === state.defaultMode || state.mode === 'off';
  if (row.hidden) return;
  $('default-info').textContent = chrome.i18n.getMessage('defaultIs', [t(MODE_LABEL[state.defaultMode])]) + ' · ';
  $('make-default').textContent = chrome.i18n.getMessage('useOnAllSites', [t(MODE_LABEL[state.mode])]);
}

function renderNotices(state) {
  $('notice-mode').value = state.noticeMode;
  $('muted-row').hidden = !state.muted;
  const list = $('allowed');
  list.replaceChildren();
  $('allowed-box').hidden = state.allowed.length === 0;
  for (const dest of state.allowed) {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = dest;
    name.title = dest;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = t('removeAllowed');
    remove.addEventListener('click', async () => {
      try {
        await send({ type: 'oak:removeAllowed', site: state.site, dest });
        state.allowed = state.allowed.filter((d) => d !== dest);
        renderNotices(state);
      } catch (e) {
        fail(e);
      }
    });
    li.append(name, remove);
    list.append(li);
  }
}

function setupUnblock(tabId) {
  $('tool-card').hidden = false;
  $('unblock').title = t('removeOverlayTitle');
  $('unblock').addEventListener('click', async () => {
    const btn = $('unblock');
    btn.disabled = true;
    try {
      const r = await send({ type: 'oak:removeOverlays', tabId });
      const parts = [];
      if (r.layers > 0) parts.push(chrome.i18n.getMessage('overlaysRemoved', [String(r.layers)]));
      if (r.unlocked) parts.push(t('scrollUnlocked'));
      $('unblock-status').textContent = parts.length ? parts.join(' ') : t('overlayNone');
      $('unblock-status').hidden = false;
    } catch (e) {
      fail(e);
    } finally {
      btn.disabled = false;
    }
  });
}

// "Block this site" (own list, asks first) and "Report…" (its own screen: an official form, with the
// address copied for it, or OakShield's form with only the site's name; OakShield itself sends nothing).
function setupSiteCard(tab, state) {
  $('block-confirm-text').textContent = chrome.i18n.getMessage('blockSiteConfirm', [state.site]);
  $('block-site').addEventListener('click', () => {
    $('block-confirm').hidden = false;
    $('block-no').focus();
  });
  $('block-no').addEventListener('click', () => { $('block-confirm').hidden = true; });
  $('block-yes').addEventListener('click', async () => {
    try {
      await send({ type: 'oak:blockTabSite', tabId: tab.id });
      window.close();
    } catch (e) {
      fail(e);
    }
  });
  $('report-site').addEventListener('click', () => {
    $('block-confirm').hidden = true;
    showReportScreen(true);
  });
  setupReportScreen(tab);
}

// The report screen replaces everything below the header while it is open; "Back" puts it all back
// as it was.
let hiddenForReport = [];
function showReportScreen(show) {
  if (show) {
    hiddenForReport = [.../** @type {HTMLCollectionOf<HTMLElement>} */ (document.body.children)].filter((el) => !el.hidden && el.tagName !== 'SCRIPT'
      && !el.classList.contains('brand') && el.id !== 'report-screen');
    for (const el of hiddenForReport) el.hidden = true;
  } else {
    for (const el of hiddenForReport) el.hidden = false;
    hiddenForReport = [];
  }
  $('report-screen').hidden = !show;
  (show ? $('report-back') : $('report-site')).focus();
}

function choice(name, value, text, detail) {
  const label = document.createElement('label');
  label.className = 'choice';
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = name;
  input.value = value;
  const span = document.createElement('span');
  span.textContent = text;
  if (detail) {
    const small = document.createElement('small');
    small.textContent = detail;
    span.append(small);
  }
  label.append(input, span);
  return label;
}

const checked = (name) => {
  const input = /** @type {HTMLInputElement | null} */ (document.querySelector(`input[name="${name}"]:checked`));
  return input ? input.value : undefined;
};

// Step 1: who to tell. Google and Microsoft open their own form (the address is copied for it);
// OakShield goes to step 2. OakShield is only offered for a site a block list can hold (no IPs).
function setupReportScreen(tab) {
  const domain = reportDomain(tab.url);
  const version = chrome.runtime.getManifest().version;
  $('report-title').textContent = chrome.i18n.getMessage('reportTitle', [domain || shortUrl(tab.url)]);
  const who = $('report-who');
  for (const r of REPORT_DANGEROUS) who.append(choice('report-who', r.id, t(r.label)));
  if (domain) who.append(choice('report-who', 'oakshield', t('reportOakShield'), t('reportOakShieldDesc')));
  who.addEventListener('change', () => { $('report-next').disabled = !checked('report-who'); });
  $('report-next').addEventListener('click', () => {
    const id = checked('report-who');
    if (id === 'oakshield') {
      $('report-step-who').hidden = true;
      $('report-step-oak').hidden = false;
      $('report-step-oak').querySelector('input').focus();
      return;
    }
    const r = REPORT_DANGEROUS.find((x) => x.id === id);
    if (r) openReport(r.url, tab.url || '').catch(() => {}).finally(() => window.close());
  });

  // Step 2 (OakShield): what is wrong, and exactly what the report will contain.
  $('report-sent-site').textContent = chrome.i18n.getMessage('reportSentSite', [domain]);
  $('report-sent-version').textContent = chrome.i18n.getMessage('reportSentVersion', [version]);
  $('report-step-oak').addEventListener('change', () => { $('report-open').disabled = !checked('report-kind'); });
  $('report-open').addEventListener('click', () => {
    const kind = checked('report-kind');
    if (kind) openOakReport(kind, domain).catch(() => {}).finally(() => window.close());
  });

  $('report-back').addEventListener('click', () => {
    if (!$('report-step-oak').hidden) {
      $('report-step-oak').hidden = true;
      $('report-step-who').hidden = false;
      $('report-next').focus();
    } else {
      showReportScreen(false);
    }
  });
}

// "Updated to 1.3.0 · See what's new" (background/news.js decides when). The version is in bold.
function showUpdateNote(version) {
  const marker = '\u0001';
  const [before, after = ''] = chrome.i18n.getMessage('popupUpdated', [marker]).split(marker);
  const strong = document.createElement('b');
  strong.textContent = version;
  $('update-text').replaceChildren(before, strong, after);
  $('update-note').hidden = false;
  $('see-news').addEventListener('click', async () => {
    await send({ type: 'oak:newsSeen' }).catch(() => {});
    await chrome.tabs.create({ url: chrome.runtime.getURL('options/options.html#news') });
    window.close();
  });
}

async function main() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;
  const state = await send({ type: 'oak:getState', tabId: tab.id });
  if (state.newsPending) showUpdateNote(state.newsPending);
  if (state.supported || (state.isFile && state.fileAccess)) setupUnblock(tab.id);
  if (!state.supported) {
    // Local files: without file access OakShield cannot act there at all, so say how to enable it.
    if (!state.isFile) $('unsupported').hidden = false;
    else if (!state.fileAccess) $('file-page').hidden = false;
    return;
  }
  $('main').hidden = false;
  $('host').textContent = state.host;
  renderMode(state.mode);
  renderDefault(state);
  renderLog(tab.id, state);
  renderNotices(state);
  setupSiteCard(tab, state);

  // Phase 5: remove overlays automatically on this site (applies from the next page load).
  $('auto-row').hidden = false;
  $('auto-row').title = t('autoOverlayTitle');
  $('auto-overlay').checked = state.autoOverlay === true;
  $('auto-overlay').addEventListener('change', async (e) => {
    try {
      await send({ type: 'oak:setAutoOverlay', site: state.site, on: e.target.checked });
      $('reload-row').hidden = false;
    } catch (err) {
      e.target.checked = !e.target.checked;
      fail(err);
    }
  });

  $('notice-mode').addEventListener('change', async (e) => {
    try {
      await send({ type: 'oak:setNoticeMode', noticeMode: e.target.value });
      state.noticeMode = e.target.value;
    } catch (e) {
      fail(e);
    }
  });
  $('unmute').addEventListener('click', async () => {
    try {
      await send({ type: 'oak:setMuted', site: state.site, muted: false });
      state.muted = false;
      renderNotices(state);
    } catch (e) {
      fail(e);
    }
  });

  for (const b of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('#modes button'))) {
    b.addEventListener('click', async () => {
      const mode = b.dataset.mode;
      try {
        await send({ type: 'oak:setMode', site: state.site, mode });
        state.mode = mode;
        renderMode(mode);
        renderDefault(state);
        $('reload-row').hidden = false;
      } catch (e) {
        fail(e);
      }
    });
  }
  $('make-default').addEventListener('click', async () => {
    try {
      await send({ type: 'oak:setDefaultMode', mode: state.mode });
      state.defaultMode = state.mode;
      renderDefault(state);
      $('reload-row').hidden = false;
    } catch (e) {
      fail(e);
    }
  });
  $('reload').addEventListener('click', () => {
    chrome.tabs.reload(tab.id);
    window.close();
  });
}

main().catch(() => { $('error').hidden = false; });
