// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — on-page notice ("toast"), top frame only.
 *
 * The background decides *whether* to notify (smart rules, grouping, muting) and sends one message
 * per update; this script only renders a single notice per tab and reports the user's choice.
 *
 * Isolation from the page:
 *   - closed shadow root: page scripts cannot read, restyle or reach the buttons;
 *   - top layer (popover) + inline !important host styles: page CSS / z-index cannot cover or hide it;
 *   - only trusted (real) clicks count; synthetic clicks by page scripts are ignored;
 *   - clickjacking: clicks in the first 500 ms after the notice appears are ignored, and if a page
 *     element opened later in the top layer (popover, modal dialog, full screen) overlaps it, the
 *     notice is raised back on top and that click is ignored;
 *   - actions are carried out by the background, which checks them against its own block log.
 */
(() => {
  if (window !== window.top || globalThis.__oakNoticeLoaded) return;
  globalThis.__oakNoticeLoaded = true;

  const t = (key, subs) => chrome.i18n.getMessage(key, subs) || key;
  const AUTO_HIDE_MS = 8000;

  // Applied through CSSOM with !important (allowed even under a strict page CSP).
  const HOST_STYLE = [
    ['all', 'initial'], ['position', 'fixed'], ['inset', '12px 12px auto auto'], ['width', '340px'],
    ['max-width', 'calc(100vw - 24px)'], ['height', 'auto'], ['margin', '0'], ['padding', '0'],
    ['border', '0'], ['background', 'transparent'], ['overflow', 'visible'], ['display', 'block'],
    ['z-index', '2147483647'], ['visibility', 'visible'], ['opacity', '1'], ['pointer-events', 'auto'],
    ['transform', 'none'], ['filter', 'none'], ['clip-path', 'none'], ['color-scheme', 'light dark'],
  ];

  const SVG_NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, children = []) {
    const n = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    n.append(...children);
    return n;
  }
  // The OakShield logo, drawn from assets/logo/oak-a-verde-hoja.svg (the same as icons/): a green
  // shield with the circuit leaf. Inline SVG, so the page cannot see or swap an extension file.
  let logoIds = 0;
  function leafIcon() {
    const id = 'oak-logo-g' + (++logoIds);
    return svg('svg', { viewBox: '0 0 128 128', width: '22', height: '22', 'aria-hidden': 'true' }, [
      svg('defs', {}, [svg('linearGradient', { id, x1: '0', y1: '0', x2: '0', y2: '1' }, [
        svg('stop', { offset: '0', 'stop-color': '#22C55E' }),
        svg('stop', { offset: '1', 'stop-color': '#166534' }),
      ])]),
      svg('path', { d: 'M64 6 L114 22 V58 C114 92 92 113 64 123 C36 113 14 92 14 58 V22 Z', fill: `url(#${id})`,
        stroke: '#052E16', 'stroke-width': '5', 'stroke-linejoin': 'round' }),
      svg('g', { transform: 'translate(64 64) scale(0.95) translate(-64 -66)' }, [
        svg('path', { fill: '#FFFFFF', d: 'M64 24 C72 24 78 30 72 38 C82 34 90 44 76 50 C90 50 96 62 78 66 C90 70 88 82 72 82 ' +
          'C70 88 68 92 66.2 94 L66.2 97.5 L61.8 97.5 L61.8 94 C60 92 58 88 56 82 C40 82 38 70 50 66 C32 62 38 50 52 50 ' +
          'C38 44 46 34 56 38 C50 30 56 24 64 24 Z' }),
        svg('circle', { cx: '64', cy: '103.2', r: '5.6', fill: 'none', stroke: '#FFFFFF', 'stroke-width': '4.2' }),
        svg('path', { d: 'M64 35 V91 M64 53 L71.5 46 M64 53 L56.5 46 M64 69 L73.5 61 M64 69 L54.5 61',
          stroke: '#16A34A', 'stroke-width': '3.6', 'stroke-linecap': 'round', fill: 'none' }),
        svg('g', { fill: '#16A34A' }, [[71.5, 46], [56.5, 46], [73.5, 61], [54.5, 61], [64, 35]]
          .map(([cx, cy]) => svg('circle', { cx: String(cx), cy: String(cy), r: '4.1' }))),
      ]),
    ]);
  }

  const CSS = `
    :host { all: initial; }
    .card { box-sizing: border-box; width: 100%; border-radius: 12px; padding: 12px 12px 10px 14px;
      font: 13px/1.35 "Segoe UI", system-ui, -apple-system, sans-serif; background: #fff; color: #0f172a;
      border: 1px solid #e2e8f0; box-shadow: 0 10px 30px rgba(0,0,0,.28); }
    @media (prefers-color-scheme: dark) {
      .card { background: #1f2124; color: #e8eaed; border-color: #3c4043; }
      .btn { border-color: #5f6368 !important; }
    }
    .hd { display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 14px; }
    .cnt { background: #b91c1c; color: #fff; border-radius: 9px; font-size: 11px; padding: 1px 7px; }
    .x { margin-left: auto; border: 0; background: transparent; color: inherit; opacity: .55; cursor: pointer;
      font-size: 16px; line-height: 1; padding: 2px 4px; border-radius: 6px; }
    .x:hover { opacity: 1; }
    .dest { margin: 8px 0 2px; font-family: Consolas, "Cascadia Mono", monospace; font-size: 12px; opacity: .85;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .why, .more { font-size: 12px; opacity: .65; }
    .acts { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
    .btn { font: inherit; font-size: 12px; border-radius: 7px; padding: 6px 10px; cursor: pointer;
      border: 1px solid #cbd5e1; background: transparent; color: inherit; }
    .btn.primary { background: #166534; border-color: #166534 !important; color: #fff; }
    .btn:focus-visible, .x:focus-visible { outline: 2px solid #16a34a; outline-offset: 1px; }
    .bar { height: 3px; border-radius: 2px; background: #16a34a; margin-top: 10px; transform-origin: left; }
    .bar.run { animation: shrink linear forwards; }
    .card.danger .bar { background: #b91c1c; }
    .scam { box-sizing: border-box; width: 100%; border-radius: 16px; padding: 26px 28px;
      font: 15px/1.5 "Segoe UI", system-ui, -apple-system, sans-serif; background: #fff; color: #0f172a;
      border: 1px solid #e2e8f0; box-shadow: 0 20px 80px rgba(0,0,0,.5); }
    @media (prefers-color-scheme: dark) { .scam { background: #1f2124; color: #e8eaed; border-color: #3c4043; } }
    .scam h1 { font-size: 22px; margin: 10px 0 8px; }
    .scam .top { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
    .scam .top svg { flex: none; width: 32px; height: 32px; }
    .scam .top h1 { margin: 0; line-height: 1.25; }
    .scam .from { font-size: 13px; font-weight: 600; opacity: .75; letter-spacing: .02em; }
    .scam p { margin: 8px 0; }
    .scam .acts { margin-top: 18px; }
    .scam .btn { font-size: 14px; padding: 9px 16px; }
    .scam .mono { word-break: break-all; }
    /* Danger warnings: a thin red border all around and a soft red glow. "Leave" stays green. */
    .scam.danger { border: 2px solid #dc2626;
      box-shadow: 0 0 0 6px rgba(220,38,38,.18), 0 0 60px rgba(220,38,38,.35), 0 20px 80px rgba(0,0,0,.5); }
    .scam .lead { font-weight: 700; }
    .scam.wrap { width: 560px; max-width: calc(100vw - 24px); margin: 12vh auto 24px; }
    .card:hover .bar.run { animation-play-state: paused; }
    @keyframes shrink { from { transform: scaleX(1); } to { transform: scaleX(0); } }
  `;

  let cachedSheet = null;
  function sheet() {
    if (!cachedSheet) {
      cachedSheet = new CSSStyleSheet();
      cachedSheet.replaceSync(CSS); // constructable stylesheet: not subject to the page's style-src
    }
    return cachedSheet;
  }

  let host = null;
  let root = null;
  let current = null; // last notice payload
  let hideTimer = null;
  let hovered = false;
  let reinserts = 0;
  let reinsertTimer = null;
  // Danger warnings (fake support, fake verification, look-alike site) stay until "Leave" or "Stay":
  // they never hide by themselves and a blocked pop-up's notice does not replace them.
  const isDanger = (n) => !!(n && n.scam && !n.device);
  let shownAt = 0; // when the notice last appeared or was raised (input protection)
  const INPUT_DELAY_MS = 500;

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function send(msg) {
    try {
      const p = chrome.runtime.sendMessage(msg);
      if (p && p.catch) p.catch(() => {});
    } catch (_) { /* extension reloaded */ }
  }

  function act(action) {
    if (!current) return;
    send({ type: 'oak:noticeAction', action, id: current.id });
    hide();
  }

  // Clicks on the notice must never reach page scripts (an ad listener on the document would
  // otherwise fire on "Allow"). This script runs at document_start, before any page script, so its
  // window capture listeners run first: they swallow every pointer/mouse/key event aimed at the
  // notice and perform the action themselves. The button is found through our own closed root.
  const SWALLOW = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'auxclick', 'dblclick',
    'contextmenu', 'touchstart', 'touchend', 'keydown', 'keyup', 'keypress'];
  function aimedAtNotice(ev) {
    if (!host) return false;
    try { return ev.composedPath().includes(host); } catch (_) { return false; }
  }
  function overlaps(a, b) {
    return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  }
  // Another top-layer element drawn over the notice (it could be a see-through decoy).
  function coveredByTopLayer() {
    if (!host) return false;
    const mine = host.getBoundingClientRect();
    const others = new Set();
    for (const sel of [':popover-open', 'dialog[open]']) {
      try { for (const e of document.querySelectorAll(sel)) others.add(e); } catch (_) { /* unsupported */ }
    }
    if (document.fullscreenElement) others.add(document.fullscreenElement);
    others.delete(host);
    for (const e of others) {
      try { if (overlaps(mine, e.getBoundingClientRect())) return true; } catch (_) { /* gone */ }
    }
    return false;
  }
  function raise() {
    try { host.hidePopover(); host.showPopover(); } catch (_) { /* no popover support */ }
    shownAt = Date.now();
    topLayerDirty = false;
  }
  // Something of the page entered the top layer after the notice did (so it may be drawn above).
  // Window capture listeners added at document_start run before any page listener.
  let topLayerDirty = false;
  const markDirty = (ev) => {
    if (host && ev.target !== host && (ev.type === 'fullscreenchange' || ev.newState === 'open')) topLayerDirty = true;
  };
  for (const type of ['beforetoggle', 'toggle', 'fullscreenchange']) addEventListener(type, markDirty, { capture: true });
  function onSwallow(ev) {
    if (!aimedAtNotice(ev)) return;
    ev.stopImmediatePropagation();
    if (ev.type !== 'click' || !ev.isTrusted || !root) return;
    ev.preventDefault();
    if (Date.now() - shownAt < INPUT_DELAY_MS) return; // appeared under the pointer just now
    if (topLayerDirty && coveredByTopLayer()) { raise(); return; }
    // Mouse click: element under the pointer. Keyboard activation (detail 0): focused element.
    const target = ev.detail === 0 ? root.activeElement : root.elementFromPoint(ev.clientX, ev.clientY);
    const button = target && target.closest ? target.closest('button[data-action]') : null;
    if (button) act(button.dataset.action);
  }
  for (const type of SWALLOW) addEventListener(type, onSwallow, { capture: true });

  // The host's own styles; `extra` overrides some of them (the large dialogs). Set again at each
  // render, so a toast never keeps a dialog's size.
  function styleHost(extra = []) {
    for (const [prop, value] of [...HOST_STYLE, ...extra]) host.style.setProperty(prop, value, 'important');
  }

  function ensureHost() {
    if (host && host.isConnected) return;
    host = document.createElement('oakshield-notice');
    for (const [prop, value] of HOST_STYLE) host.style.setProperty(prop, value, 'important');
    try { host.popover = 'manual'; } catch (_) { /* older engines: fixed + z-index fallback */ }
    root = host.attachShadow({ mode: 'closed' });
    root.adoptedStyleSheets = [sheet()];
    (document.documentElement || document).appendChild(host);
    try { host.showPopover(); } catch (_) { /* not supported or already open */ }
    shownAt = Date.now();
    topLayerDirty = false;
    host.addEventListener('pointerenter', () => { hovered = true; clearTimeout(hideTimer); });
    host.addEventListener('pointerleave', () => { hovered = false; if (!isDanger(current)) scheduleHide(AUTO_HIDE_MS / 2); });
  }

  function scheduleHide(ms) {
    clearTimeout(hideTimer);
    if (isDanger(current)) return;
    hideTimer = setTimeout(() => { if (!hovered) hide(); }, ms);
  }

  function render(n) {
    ensureHost();
    styleHost();
    shownAt = Date.now(); // new content under the pointer: input protection again
    const card = el('div', 'card');
    card.setAttribute('role', 'status');
    card.setAttribute('aria-live', 'polite');

    const hd = el('div', 'hd');
    if (n.danger) card.classList.add('danger');
    hd.append(leafIcon(), el('span', null, n.title || t(n.kind === 'redirect' ? 'noticeRedirectTitle' : 'noticePopupTitle')));
    if (n.count > 1) hd.append(el('span', 'cnt', '×' + n.count));
    const close = el('button', 'x', '✕');
    close.type = 'button';
    close.title = t('noticeClose');
    close.setAttribute('aria-label', t('noticeClose'));
    close.dataset.action = 'dismiss';
    hd.append(close);

    const dest = el('div', 'dest', n.display);
    dest.title = n.url;
    const why = el('div', 'why', n.reasonLabel);
    card.append(hd, dest, why);
    if (n.others > 0) card.append(el('div', 'more', t('noticeMore', [String(n.others)])));

    if (n.canAllow) {
      const acts = el('div', 'acts');
      const once = el('button', 'btn primary', n.actionLabel || t(n.kind === 'redirect' ? 'noticeContinue' : 'noticeAllowOnce'));
      once.type = 'button';
      once.dataset.action = 'once';
      acts.append(once);
      if (n.allowAlways !== false) {
        const always = el('button', 'btn', n.alwaysLabel || t('noticeAllowAlways'));
        always.type = 'button';
        always.title = n.alwaysTitle || t('noticeAllowAlwaysTitle', [n.destSite, n.site]);
        always.dataset.action = 'always';
        acts.append(always);
      }
      card.append(acts);
    }

    const bar = el('div', 'bar run');
    bar.style.animationDuration = AUTO_HIDE_MS + 'ms';
    card.append(bar);

    root.replaceChildren(card);
    watchRemoval();
    scheduleHide(AUTO_HIDE_MS);
  }

  // Fake tech-support page, fake verification steps, look-alike site or device sign-in reminder: a
  // large dialog in the middle of the screen (a tech-support page's traps were already disarmed by
  // the main-world guard). Same isolation as the toast.
  // The dangerous ones (all but the device reminder, and a look-alike only when a password is about
  // to be typed) also cover the whole page with a dark layer: nothing behind can be clicked until
  // "Leave" or "Stay". The layer is the host itself, so its clicks are swallowed like the dialog's.
  const BLOCKING_HOST = [['inset', '0'], ['width', '100vw'], ['height', '100vh'], ['max-width', 'none'],
    ['background', 'rgba(0, 0, 0, 0.6)'], ['overflow', 'auto']];
  const DIALOG_HOST = [['inset', '12vh auto auto 50%'], ['transform', 'translateX(-50%)'], ['width', '560px']];
  // The red shield with, beside it, who is speaking ("OakShield warning") and the title.
  function top(title) {
    const row = el('div', 'top');
    const words = el('div');
    words.append(el('div', 'from', t('dangerFrom')), el('h1', null, title));
    row.append(leafIcon(), words);
    return row;
  }
  function renderScam(n) {
    ensureHost();
    const blocking = !n.device && (!n.phishing || n.password);
    styleHost(blocking ? BLOCKING_HOST : DIALOG_HOST);
    shownAt = Date.now(); // new content under the pointer: input protection again
    clearTimeout(hideTimer);
    const card = el('div', blocking ? 'scam wrap' : 'scam');
    if (!n.device) card.classList.add('danger');
    card.setAttribute('role', 'alertdialog');
    if (n.device) {
      // Official device sign-in page: a reminder, nothing was blocked.
      card.setAttribute('role', 'dialog');
      card.append(leafIcon(), el('p', null, t('deviceCodeText')));
      const acts = el('div', 'acts');
      const ok = el('button', 'btn primary', t('deviceCodeOk'));
      ok.type = 'button';
      ok.dataset.action = 'dismiss';
      acts.append(ok);
      card.append(acts);
      root.replaceChildren(card);
      watchRemoval();
      try { ok.focus(); } catch (_) { /* ignore */ }
      return;
    }
    if (n.lure) {
      card.append(top(t('lureTitle')), el('p', null, t('lureText')));
    } else if (n.phishing && n.clone) {
      // A copy of a brand's sign-in page: what to do first, then why.
      card.append(top(t('cloneTitle')), el('p', 'lead', t('cloneText1')), el('p', null, t('cloneText2', [n.legit, n.host])));
    } else if (n.phishing) {
      card.append(top(t('phishTitle')), el('p', null, t('phishText', [n.host, n.legit])));
      card.lastChild.classList.add('mono');
      card.append(el('p', null, t(n.password ? 'phishPassword' : 'phishAdvice', [n.legit])));
    } else {
      // The instruction first and in bold: many people read only that.
      card.append(top(t('scamTitle')), el('p', 'lead', t('scamText1')), el('p', null, t('scamText2')));
    }
    const acts = el('div', 'acts');
    const leave = el('button', 'btn primary', t('scamLeave'));
    leave.type = 'button';
    leave.dataset.action = 'leave';
    const stay = el('button', 'btn', t(n.phishing || n.lure ? 'phishClose' : 'scamStay'));
    stay.type = 'button';
    stay.dataset.action = 'dismiss';
    acts.append(leave, stay);
    if (n.phishing && n.canTrust) {
      const trust = el('button', 'btn', t('phishTrust'));
      trust.type = 'button';
      trust.dataset.action = 'trust';
      acts.append(trust);
    }
    card.append(acts);
    root.replaceChildren(card);
    watchRemoval();
    try { leave.focus(); } catch (_) { /* ignore */ }
  }

  function hide() {
    clearTimeout(hideTimer);
    clearTimeout(reinsertTimer);
    current = null;
    observer.disconnect();
    if (host) {
      try { host.hidePopover(); } catch (_) { /* ignore */ }
      host.remove();
    }
    host = null;
    root = null;
    hovered = false;
  }

  // If page scripts remove the notice while it is visible, put it back: a few times for a notice, always
  // for a danger warning (after the first few, a moment later, so a page fighting it cannot hang itself).
  // Only active while a notice is shown, and only watches the root element's direct children.
  function reinsert() {
    if (!current || !host || host.isConnected) return;
    host = null;
    if (current.scam) renderScam(current);
    else render(current);
  }
  const observer = new MutationObserver(() => {
    if (!current || !host || host.isConnected) return;
    if (reinserts < 3) {
      reinserts++;
      reinsert();
    } else if (isDanger(current)) {
      clearTimeout(reinsertTimer);
      reinsertTimer = setTimeout(reinsert, 250);
    }
  });
  function watchRemoval() {
    observer.disconnect();
    if (document.documentElement) observer.observe(document.documentElement, { childList: true });
  }

  chrome.runtime.onMessage.addListener((msg, sender) => {
    if (!msg || sender.id !== chrome.runtime.id) return;
    if (msg.type === 'oak:notice' && msg.notice && typeof msg.notice === 'object') {
      if (isDanger(current) && host) return; // still blocked and logged; the danger warning stays
      const n = msg.notice;
      current = {
        id: String(n.id || ''),
        kind: ['redirect', 'download', 'clipboard', 'protocol', 'overlay'].includes(n.kind) ? n.kind : 'popup',
        title: String(n.title || ''),
        actionLabel: String(n.actionLabel || ''),
        alwaysLabel: String(n.alwaysLabel || ''),
        alwaysTitle: String(n.alwaysTitle || ''),
        allowAlways: n.allowAlways !== false,
        danger: n.danger === true,
        url: String(n.url || ''),
        display: String(n.display || ''),
        reasonLabel: String(n.reasonLabel || ''),
        count: Number(n.count) || 1,
        others: Number(n.others) || 0,
        canAllow: n.canAllow === true,
        site: String(n.site || ''),
        destSite: String(n.destSite || ''),
      };
      render(current);
    } else if (msg.type === 'oak:scamWarning') {
      current = { id: String(msg.id || ''), scam: true, lure: msg.variant === 'lure' };
      renderScam(current);
    } else if (msg.type === 'oak:deviceCodeNotice') {
      current = { id: '', scam: true, device: true };
      renderScam(current);
    } else if (msg.type === 'oak:phishingWarning' && msg.warning && typeof msg.warning === 'object') {
      const w = msg.warning;
      current = { id: String(w.id || ''), scam: true, phishing: true, host: String(w.host || ''),
        legit: String(w.legit || ''), password: w.password === true, clone: w.clone === true, canTrust: w.canTrust !== false };
      renderScam(current);
    }
  });
})();
