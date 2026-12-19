// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — "Remove overlay & unlock scroll". Injected into the top frame when the user presses
 * the button in the toolbar popup, or — on sites the user chose for "Remove overlays automatically"
 * (phase 5) — as a content script after the page loads (content/flags/unblock-auto.js runs first).
 *
 *   - hides fixed layers that cover most of the viewport *and have page content underneath*
 *     (so an app whose whole UI is one fixed container is left alone);
 *   - closes the site's modal <dialog>s and popovers (never OakShield's own notice);
 *   - undoes the usual scroll locks: overflow hidden on html/body, body position: fixed
 *     (restoring the scroll position it encoded), pointer-events: none;
 *   - from the button: keeps watching for 10 s, because many sites put the layer straight back;
 *   - automatic: keeps watching while the page is open, also after the user's clicks. Each layer it
 *     takes away is reported once, and the background shows a notice with "Show it" (the layer comes
 *     back and is left alone on this page) and "Allow on this site" (automatic removal off there).
 * The value of the last expression is returned to chrome.scripting.executeScript.
 */
(() => {
  const OWN = 'oakshield-notice';
  const auto = globalThis.__oakUnblockAuto === true;
  globalThis.__oakUnblockAuto = false; // a later manual run from the popup is not automatic
  const BUTTON_WATCH_MS = 10000;
  const AUTO_MIN_GAP_MS = 200; // automatic watch: at most one sweep every 200 ms
  const MAX_REPORTS = 20;      // notices per page, whatever the page does
  const doc = document;
  const html = doc.documentElement;
  const state = globalThis.__oakUnblock || (globalThis.__oakUnblock = {
    layers: 0,
    stop: null,          // ends the button's short watch
    autoOn: false,       // the automatic watch runs for the life of the page
    stopAuto: null,
    nextToken: 1,
    hidden: new Map(),   // token -> { el, how, display, priority }
    tokens: new WeakMap(), // element -> token
    allowed: new WeakSet(), // layers the user chose to see again ("Show it")
    reports: 0,
    listening: false,
  });

  const important = (el, prop, value) => el.style.setProperty(prop, value, 'important');

  function coverage(el) {
    const r = el.getBoundingClientRect();
    const w = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0));
    const h = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
    return (w * h) / Math.max(1, innerWidth * innerHeight);
  }

  // Judged on the element's current state only: pages often show the *same* layer again
  // (style.display = 'flex' replaces our inline display:none), and it must be removable again.
  function isLayer(el) {
    if (!el || el === html || el === doc.body || el.localName === OWN) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    return cs.position === 'fixed' && coverage(el) >= 0.5;
  }

  // The outermost fixed, screen-covering ancestor of `el` (the whole overlay, not one child of it).
  function layerOf(el) {
    let found = null;
    for (let n = el; n && n !== doc.body && n !== html; n = n.parentElement) if (isLayer(n)) found = n;
    return found;
  }

  // Remembers how a layer was taken away, so "Show it" can bring it back as it was.
  function remember(el, how) {
    let token = state.tokens.get(el);
    if (!token) {
      token = state.nextToken++;
      state.tokens.set(el, token);
    }
    const rec = { el, how };
    if (how === 'style') {
      rec.display = el.style.getPropertyValue('display');
      rec.priority = el.style.getPropertyPriority('display');
    }
    const first = !state.hidden.has(token);
    state.hidden.set(token, rec);
    return { token, first };
  }

  function report(token) {
    if (state.reports >= MAX_REPORTS) return;
    state.reports++;
    try {
      const p = chrome.runtime.sendMessage({ type: 'oak:overlayHidden', token });
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) { /* extension reloaded */ }
  }

  // `ctx.manual`: the user pressed the button, so every layer goes, also one shown again before.
  // `ctx.report`: automatic removal, which tells the user about each layer once.
  function takeAway(el, how, ctx, act) {
    if (state.allowed.has(el)) {
      if (!ctx.manual) return false;
      state.allowed.delete(el);
    }
    const { token, first } = remember(el, how);
    act();
    state.layers++;
    if (ctx.report && first) report(token);
    return true;
  }

  const POINTS = [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75], [0.5, 0.15], [0.5, 0.85]];

  function sweepLayers(ctx) {
    // Several passes: traps are often stacked (an invisible link above a dark modal).
    for (let pass = 0; pass < 6; pass++) {
      let removed = false;
      for (const [fx, fy] of POINTS) {
        const stack = doc.elementsFromPoint(innerWidth * fx, innerHeight * fy);
        for (const el of stack) {
          const layer = layerOf(el);
          if (!layer) continue;
          if (state.allowed.has(layer) && !ctx.manual) break; // the user wants this one
          // Only if something of the page lies underneath it.
          const below = stack.some((n) => n !== html && n !== doc.body && !layer.contains(n) && n.localName !== OWN);
          if (below && takeAway(layer, 'style', ctx, () => important(layer, 'display', 'none'))) removed = true;
          break; // re-sample this point after a change
        }
      }
      if (!removed) break;
    }
  }

  function closeModals(ctx) {
    for (const d of /** @type {NodeListOf<HTMLDialogElement>} */ (doc.querySelectorAll('dialog[open]'))) {
      try {
        if (d.matches(':modal')) takeAway(d, 'dialog', ctx, () => d.close());
      } catch (_) { /* ignore */ }
    }
    /** @type {ArrayLike<HTMLElement> & Iterable<HTMLElement>} */
    let open = [];
    try { open = /** @type {NodeListOf<HTMLElement>} */ (doc.querySelectorAll(':popover-open')); } catch (_) { /* unsupported */ }
    for (const p of open) {
      if (p.localName === OWN) continue;
      try { takeAway(p, 'popover', ctx, () => p.hidePopover()); } catch (_) { /* ignore */ }
    }
  }

  // A layer the user brought back is on screen: its scroll lock is wanted too.
  function allowedLayerShown() {
    for (const rec of state.hidden.values()) {
      if (!state.allowed.has(rec.el) || !rec.el.isConnected) continue;
      try { if (getComputedStyle(rec.el).display !== 'none') return true; } catch (_) { /* gone */ }
    }
    return false;
  }

  function unlockScroll() {
    let changed = false;
    for (const el of [html, doc.body]) {
      if (!el) continue;
      const cs = getComputedStyle(el);
      if (/hidden|clip/.test(cs.overflowY) || /hidden|clip/.test(cs.overflow)) {
        important(el, 'overflow-y', el === html ? 'auto' : 'visible');
        changed = true;
      }
      if (cs.pointerEvents === 'none') { important(el, 'pointer-events', 'auto'); changed = true; }
      if (cs.touchAction === 'none') { important(el, 'touch-action', 'auto'); changed = true; }
    }
    const body = doc.body;
    if (body) {
      const cs = getComputedStyle(body);
      if (cs.position === 'fixed') {
        // Scroll-lock trick: body fixed at top: -scrollY. Unfix it and go back to that position.
        const y = -parseFloat(cs.top) || 0;
        important(body, 'position', 'static');
        important(body, 'top', 'auto');
        if (y > 0) scrollTo(0, y);
        changed = true;
      }
      if (cs.height !== 'auto' && /hidden|clip/.test(cs.overflowY)) important(body, 'height', 'auto');
    }
    return changed;
  }

  function run(ctx) {
    closeModals(ctx);
    sweepLayers(ctx);
    if (!ctx.manual && allowedLayerShown()) return false;
    return unlockScroll();
  }

  // "Show it" on OakShield's notice: put the layer back as it was and leave it alone on this page.
  function restore(token) {
    const rec = state.hidden.get(token);
    if (!rec) return;
    state.allowed.add(rec.el);
    try {
      if (rec.how === 'dialog') rec.el.showModal();
      else if (rec.how === 'popover') rec.el.showPopover();
      else if (rec.display) rec.el.style.setProperty('display', rec.display, rec.priority);
      else rec.el.style.removeProperty('display');
    } catch (_) { /* gone or not allowed */ }
  }

  if (!state.listening) {
    state.listening = true;
    chrome.runtime.onMessage.addListener((msg, sender) => {
      if (!msg || sender.id !== chrome.runtime.id || msg.type !== 'oak:overlayShow') return;
      if (msg.stop === true) {
        // "Allow on this site": stop watching and bring back everything taken away on this page.
        if (state.stopAuto) state.stopAuto();
        for (const token of [...state.hidden.keys()]) restore(token);
        return;
      }
      restore(Number(msg.token));
    });
  }

  // Watches the page and sweeps again when something changes. `hidden` matters as much as
  // `style`: many sites show their layer by removing the hidden attribute.
  function watch(ctx, minGap) {
    let queued = false;
    let last = 0;
    let timer = 0;
    const sweep = () => { queued = false; last = Date.now(); run(ctx); };
    const observer = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      const wait = minGap - (Date.now() - last);
      if (wait > 0) timer = setTimeout(() => requestAnimationFrame(sweep), wait);
      else requestAnimationFrame(sweep);
    });
    observer.observe(html, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'open', 'hidden'] });
    return () => { clearTimeout(timer); observer.disconnect(); };
  }

  const before = state.layers;
  let unlocked = false;

  if (auto) {
    const ctx = { manual: false, report: true };
    if (!state.autoOn) {
      state.autoOn = true;
      const end = watch(ctx, AUTO_MIN_GAP_MS);
      state.stopAuto = () => { end(); state.autoOn = false; state.stopAuto = null; };
    }
    unlocked = run(ctx);
  } else {
    const ctx = { manual: true, report: false };
    unlocked = run(ctx);
    // Short watch: re-apply if the page brings the layer or the lock back. With the automatic
    // watch already running, it does that for the whole visit.
    if (state.stop) state.stop(); // end the previous short watch first
    if (!state.autoOn) {
      const end = watch({ manual: false, report: false }, 0);
      const timer = setTimeout(() => stop(), BUTTON_WATCH_MS);
      const stop = () => {
        clearTimeout(timer);
        end();
        if (state.stop === stop) state.stop = null;
      };
      state.stop = stop;
    }
  }

  return { layers: state.layers - before, unlocked };
})();
