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

  for (const kind of ['click', 'auxclick', 'contextmenu']) {
    addEventListener(kind, (ev) => {
      if (!ev.isTrusted) return;
      const click = dom.buildClick(kind, ev, pre);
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
        if (getComputedStyle(r.target).display !== 'none') keepHidden(r.target);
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
    const el = ev.composedPath ? ev.composedPath()[0] : ev.target;
    if (el && el.localName === 'input' && String(el.type).toLowerCase() === 'password') {
      passwordSeen = true;
      if (suspicious()) send({ type: 'oak:phishCheck', trigger: 'password' });
    }
  }, { capture: true, passive: true });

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
      data = JSON.parse(typeof ev.detail === 'string' ? ev.detail : '');
    } catch (_) {
      return;
    }
    if (!data || typeof data.u !== 'string' || typeof data.r !== 'string') return;
    const kind = data.k === 'redirect' || data.k === 'safety' ? data.k : 'popup';
    send({ type: 'oak:blocked', url: data.u.slice(0, 2048), reason: data.r.slice(0, 40), kind });
  }, true);
})();
