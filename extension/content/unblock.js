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
 *   - keeps watching for 10 s, because many sites put the layer straight back. In automatic mode
 *     it watches for 30 s (anti-adblock walls often appear late) but stops at the user's first
 *     real click or key press, so a layer the user opens on purpose (a gallery, a menu) stays.
 * The value of the last expression is returned to chrome.scripting.executeScript.
 */
(() => {
  const OWN = 'oakshield-notice';
  const auto = globalThis.__oakUnblockAuto === true;
  globalThis.__oakUnblockAuto = false; // a later manual run from the popup is not automatic
  const WATCH_MS = auto ? 30000 : 10000;
  const doc = document;
  const html = doc.documentElement;
  const state = globalThis.__oakUnblock || (globalThis.__oakUnblock = { layers: 0, stop: null });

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

  function hide(el) {
    important(el, 'display', 'none');
    state.layers++;
  }

  const POINTS = [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75], [0.5, 0.15], [0.5, 0.85]];

  function sweepLayers() {
    // Several passes: traps are often stacked (an invisible link above a dark modal).
    for (let pass = 0; pass < 6; pass++) {
      let removed = false;
      for (const [fx, fy] of POINTS) {
        const stack = doc.elementsFromPoint(innerWidth * fx, innerHeight * fy);
        for (const el of stack) {
          const layer = layerOf(el);
          if (!layer) continue;
          // Only if something of the page lies underneath it.
          const below = stack.some((n) => n !== html && n !== doc.body && !layer.contains(n) && n.localName !== OWN);
          if (below) { hide(layer); removed = true; }
          break; // re-sample this point after a change
        }
      }
      if (!removed) break;
    }
  }

  function closeModals() {
    for (const d of doc.querySelectorAll('dialog[open]')) {
      try {
        if (d.matches(':modal')) { d.close(); state.layers++; }
      } catch (_) { /* ignore */ }
    }
    let open = [];
    try { open = doc.querySelectorAll(':popover-open'); } catch (_) { /* unsupported */ }
    for (const p of open) {
      if (p.localName === OWN) continue;
      try { p.hidePopover(); state.layers++; } catch (_) { /* ignore */ }
    }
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

  function run() {
    closeModals();
    sweepLayers();
    return unlockScroll();
  }

  const before = state.layers;
  const unlocked = run();

  // Short watch: re-apply if the page brings the layer or the lock back.
  if (state.stop) state.stop(); // end the previous watch (and its listeners) first
  let queued = false;
  const observer = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; run(); });
  });
  observer.observe(html, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'open'] });
  let timer = 0;
  const onUser = (e) => { if (e.isTrusted) stop(); };
  function stop() {
    clearTimeout(timer);
    observer.disconnect();
    removeEventListener('pointerdown', onUser, true);
    removeEventListener('keydown', onUser, true);
    if (state.stop === stop) state.stop = null;
  }
  state.stop = stop;
  timer = setTimeout(stop, WATCH_MS);
  if (auto) {
    addEventListener('pointerdown', onUser, true);
    addEventListener('keydown', onUser, true);
  }

  return { layers: state.layers - before, unlocked };
})();
