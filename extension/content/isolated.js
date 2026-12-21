// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — isolated-world content script.
 *
 * Reports the user's trusted clicks (and what they visibly pointed at) to the background tab
 * guard, which uses them to decide whether a new tab/window was really wanted. Page scripts
 * cannot forge these: synthetic events have isTrusted === false and are ignored, and pages
 * cannot reach this world or the extension's messaging.
 */
(() => {
  const shared = globalThis.__oakShared;
  if (!shared || !shared.dom || globalThis.__oakIsolatedLoaded) return;
  globalThis.__oakIsolatedLoaded = true;
  const { dom } = shared;

  let pre = null;

  function send(msg) {
    try {
      const p = chrome.runtime.sendMessage(msg);
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) {
      // Extension reloaded/updated: this orphaned script can no longer talk to it.
    }
  }

  const opts = { capture: true, passive: true };

  addEventListener('pointerdown', (ev) => {
    if (ev.isTrusted) pre = dom.snapshot(ev);
  }, opts);

  // The invisible layer the user last clicked, kept briefly in case it turns out to be a trap.
  let lastOverlay = null; // { el, t }
  const NEUTRALIZE_WINDOW_MS = 10000;

  // Right-click: what the browser's "Search the web for…" / "Search image with…" would use, so the
  // background can tell that search from a pop-up the page opened. Kept only in memory, briefly.
  const MAX_SELECTION = shared.policy ? shared.policy.SELECTION_MAX : 1000;
  function selectedText() {
    try {
      const el = /** @type {HTMLInputElement} */ (document.activeElement);
      if (el && (el.localName === 'textarea' || (el.localName === 'input' && String(el.type).toLowerCase() !== 'password'))) {
        const { selectionStart: a, selectionEnd: b } = el;
        if (typeof a === 'number' && typeof b === 'number' && b > a) return String(el.value).slice(a, b);
      }
      const s = getSelection();
      return s ? s.toString() : '';
    } catch (_) {
      return ''; // inputs without a text selection (type=email…) throw
    }
  }

  for (const kind of ['click', 'auxclick', 'contextmenu']) {
    addEventListener(kind, (ev) => {
      if (!ev.isTrusted) return;
      const click = dom.buildClick(kind, ev, pre);
      if (kind === 'contextmenu') {
        const el = dom.elementFrom(ev);
        click.selection = selectedText().slice(0, MAX_SELECTION);
        click.image = !!el && el.localName === 'img';
      }
      if (click.overlay) {
        const el = dom.overlayElement(dom.elementFrom(ev));
        if (el) lastOverlay = { el, t: Date.now() };
      }
      send({ type: 'oak:click', click });
    }, opts);
  }

  // OakShield blocked something launched from a click on an invisible layer: that layer is a trap,
  // so take it out of the way, or it would swallow every following click on the page.
  // Only the layer this frame itself saw being clicked, and only shortly after.
  // A layer proven to be a trap stays hidden for the life of the page: sites often show the same
  // element again (style.display = 'block' replaces our inline display:none).
  function keepHidden(el) {
    el.style.setProperty('pointer-events', 'none', 'important');
    el.style.setProperty('display', 'none', 'important');
  }
  const trapWatcher = new MutationObserver((records) => {
    for (const r of records) {
      try {
        const target = /** @type {Element} */ (r.target); // attribute records: always an element
        if (getComputedStyle(target).display !== 'none') keepHidden(target);
      } catch (_) { /* element gone */ }
    }
  });

  // A download started from this page: does it look like a fake "update your browser" page?
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || sender.id !== chrome.runtime.id || msg.type !== 'oak:pageSignals' || window !== window.top) return;
    const safety = globalThis.__oakSafety;
    let text = '';
    try { text = document.title + ' ' + (document.body ? document.body.innerText : ''); } catch (_) { /* ignore */ }
    sendResponse({ fakeUpdate: !!safety && safety.looksLikeFakeUpdate(text, shared.site.siteOf(location.href)) });
  });

  chrome.runtime.onMessage.addListener((msg, sender) => {
    if (!msg || sender.id !== chrome.runtime.id || msg.type !== 'oak:neutralizeOverlay') return;
    const o = lastOverlay;
    lastOverlay = null;
    if (!o || Date.now() - o.t > NEUTRALIZE_WINDOW_MS || !o.el.isConnected) return;
    keepHidden(o.el);
    trapWatcher.observe(o.el, { attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
  });

  // Look-alike domains (phase 4): the background checks this frame's address when the page loads
  // (top frame) and when a password field first gets focus (any frame).
  // Pre-filtered here with the same heuristic, so ordinary pages never wake the background.
  const suspicious = () => { try { return shared.lookalike.check(location.hostname).suspicious; } catch (_) { return false; } };
  if (window === window.top) {
    const loaded = () => { if (suspicious()) send({ type: 'oak:phishCheck', trigger: 'load' }); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', loaded, { once: true });
    else loaded();
  }
  let passwordSeen = false;
  addEventListener('focusin', (ev) => {
    if (passwordSeen || !ev.isTrusted) return;
    const el = /** @type {HTMLInputElement} */ (ev.composedPath ? ev.composedPath()[0] : ev.target);
    if (el && el.localName === 'input' && String(el.type).toLowerCase() === 'password') {
      passwordSeen = true;
      if (suspicious()) send({ type: 'oak:phishCheck', trigger: 'password' });
    }
  }, { capture: true, passive: true });

  // Cloned sign-in pages (session theft through a copy of the real sign-in page): the official
  // page's own fields on another domain. Looked for when the page has loaded, a little later (the
  // sign-in pages draw their form with script) and when a field gets focus. Only the brand goes to
  // the background, which checks the domain again from the address the browser reports.
  let cloneSent = false;
  const cloneCheck = () => {
    if (cloneSent || !/^https?:$/.test(location.protocol)) return;
    try {
      const { lookalike } = shared;
      const brand = lookalike.cloneBrand(document);
      if (!brand || lookalike.isOfficialFor(brand, location.hostname)) return;
      cloneSent = true;
      send({ type: 'oak:cloneCheck', brand });
    } catch (_) { /* ignore */ }
  };
  const cloneLater = () => { cloneCheck(); setTimeout(cloneCheck, 1500); setTimeout(cloneCheck, 4000); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', cloneLater, { once: true });
  else cloneLater();
  addEventListener('focusin', (ev) => {
    if (cloneSent || !ev.isTrusted) return;
    const el = /** @type {Element} */ (ev.composedPath ? ev.composedPath()[0] : ev.target);
    if (el && el.localName === 'input') cloneCheck();
  }, { capture: true, passive: true });

  // Official "enter the code shown on your device" pages: the background checks the address against
  // the one the browser reports and shows a reminder. Also after in-page navigations (single-page sites).
  if (window === window.top) {
    let lastDeviceUrl = '';
    const deviceCheck = () => {
      const url = location.href;
      if (url === lastDeviceUrl) return;
      lastDeviceUrl = url;
      try { if (shared.lookalike.isDeviceCodePage(url)) send({ type: 'oak:deviceCodeCheck', url: url.slice(0, 2048) }); } catch (_) { /* ignore */ }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', deviceCheck, { once: true });
    else deviceCheck();
    // history.pushState (how single-page sites change pages) only fires currententrychange.
    try { globalThis.navigation.addEventListener('currententrychange', deviceCheck); } catch (_) { /* no Navigation API */ }
  }

  // ClickFix lures (fake "verify you are human" steps to run a command). The visible text of this
  // frame is checked after it loads, when it changes and after each real click, for a while; the
  // background decides (the ClickFix switch) and puts the whole tab in "lure mode".
  const safety = globalThis.__oakSafety;
  if (safety && safety.looksLikeCommandLure) {
    let lureFound = false;
    let lastScan = 0;
    let scanTimer = 0;
    const WATCH_MS = 120000;     // DOM changes are followed this long after load…
    const CLICK_WATCH_MS = 30000; // …and this long after each real click
    let watchUntil = Date.now() + WATCH_MS;
    // Cheap first pass on the raw text: most pages never mention any kind of human check.
    const HINT = /robot|human|humano|verif/i;
    const scan = () => {
      scanTimer = 0;
      if (lureFound || !document.body) return;
      lastScan = Date.now();
      let text = '';
      try {
        if (!HINT.test(document.body.textContent || '')) return;
        text = document.title + ' ' + document.body.innerText;
      } catch (_) { return; }
      if (!safety.looksLikeCommandLure(text)) return;
      lureFound = true;
      lureObserver.disconnect();
      send({ type: 'oak:blocked', url: location.href.slice(0, 2048), reason: 'clickfix-lure', kind: 'safety' });
    };
    // At most one scan every 1.5 s (innerText lays the page out).
    const schedule = (delay = 0) => {
      if (lureFound || scanTimer) return;
      if (Date.now() > watchUntil) { lureObserver.disconnect(); return; }
      scanTimer = setTimeout(scan, Math.max(delay, 1500 - (Date.now() - lastScan)));
    };
    // Steps are often in the page from the start, hidden until the check box is ticked.
    const WATCH_OPTS = { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'style', 'class', 'open'] };
    const lureObserver = new MutationObserver(() => schedule(300));
    const startWatching = () => {
      if (!document.documentElement) return;
      lureObserver.observe(document.documentElement, WATCH_OPTS);
      schedule();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startWatching, { once: true });
    else startWatching();
    addEventListener('click', (ev) => {
      if (!ev.isTrusted || lureFound) return;
      watchUntil = Math.max(watchUntil, Date.now() + CLICK_WATCH_MS);
      if (document.documentElement) lureObserver.observe(document.documentElement, WATCH_OPTS);
      schedule(500);
    }, opts);
  }

  // Lure mode for this tab (sent by the background to every frame): the main-world guard then
  // replaces whatever the page copies by script. Dispatched on window: the guard's listener there was
  // added before any page script. A page can only send this to itself, which blocks its own copies.
  chrome.runtime.onMessage.addListener((msg, sender) => {
    if (!msg || sender.id !== chrome.runtime.id || msg.type !== 'oak:lureMode') return;
    try { dispatchEvent(new CustomEvent('oakshield:lure')); } catch (_) { /* ignore */ }
  });

  // Blocks performed by the main-world guard. The page could forge these events, so they
  // only ever feed the counter/log (rate-limited), never any allow decision.
  const REPORT_LIMIT = 20;
  const REPORT_WINDOW_MS = 10000;
  let reports = [];
  document.addEventListener('oakshield:blocked', (ev) => {
    const now = Date.now();
    reports = reports.filter((t) => now - t < REPORT_WINDOW_MS);
    if (reports.length >= REPORT_LIMIT) return;
    reports.push(now);
    let data;
    try {
      const detail = /** @type {CustomEvent} */ (ev).detail;
      data = JSON.parse(typeof detail === 'string' ? detail : '');
    } catch (_) {
      return;
    }
    if (!data || typeof data.u !== 'string' || typeof data.r !== 'string') return;
    const kind = data.k === 'redirect' || data.k === 'safety' ? data.k : 'popup';
    send({ type: 'oak:blocked', url: data.u.slice(0, 2048), reason: data.r.slice(0, 40), kind });
  }, true);
})();
