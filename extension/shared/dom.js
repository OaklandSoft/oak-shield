// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — DOM helpers used to describe a user's click (intent) in both the main world
 * and the isolated world. Native methods are captured at load time (document_start, before
 * any page script) so later page tampering with prototypes cannot fool the checks.
 */
(() => {
  const ns = (globalThis.__oakShared = globalThis.__oakShared || {});
  if (ns.dom) return;
  if (typeof Element === 'undefined') return; // not a DOM context (service worker / Node)

  const A = Reflect.apply;
  const dateNow = Date.now;
  const URLCtor = URL;
  const closest = Element.prototype.closest;
  const getAttr = Element.prototype.getAttribute;
  const hasAttr = Element.prototype.hasAttribute;
  const getRect = Element.prototype.getBoundingClientRect;
  const contains = Node.prototype.contains;
  const getRootNode = Node.prototype.getRootNode;
  const composedPath = Event.prototype.composedPath;
  const gcs = globalThis.getComputedStyle;
  const childCountGet = Object.getOwnPropertyDescriptor(Element.prototype, 'childElementCount').get;
  const textGet = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent').get;
  const parentElGet = Object.getOwnPropertyDescriptor(Node.prototype, 'parentElement').get;
  const ownerDocGet = Object.getOwnPropertyDescriptor(Node.prototype, 'ownerDocument').get;
  const baseURIGet = Object.getOwnPropertyDescriptor(Node.prototype, 'baseURI').get;
  const formGet = (() => {
    const d = Object.getOwnPropertyDescriptor(HTMLButtonElement.prototype, 'form');
    return d && d.get;
  })();
  const inputFormGet = (() => {
    const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'form');
    return d && d.get;
  })();

  const LINK_SEL = 'a[href],area[href]';
  const SUBMIT_SEL = 'button:not([type]),button[type="submit"],input[type="submit"],input[type="image"]';
  const INTERACTIVE_SEL = 'a[href],area[href],button,input,select,textarea,label,summary,' +
    '[role="button"],[role="link"],[role="menuitem"],[role="tab"],[role="checkbox"],[onclick],video,audio';

  function elementFrom(ev) {
    let n = null;
    try {
      const path = A(composedPath, ev, []);
      n = path && path.length ? path[0] : ev.target;
    } catch (_) {
      n = ev.target;
    }
    let guard = 0;
    while (n && n.nodeType !== 1 && guard++ < 5) {
      if (n.nodeType === 3) n = A(parentElGet, n, []);
      else n = null; // document / window / shadow root: no element
    }
    return n && n.nodeType === 1 ? n : null;
  }

  function closestDeep(el, sel) {
    let n = el;
    let guard = 0;
    while (n && guard++ < 20) {
      const hit = A(closest, n, [sel]);
      if (hit) return hit;
      const root = /** @type {ShadowRoot} */ (A(getRootNode, n, [])); // a document has no host
      n = root && root.host ? root.host : null;
    }
    return null;
  }

  function resolveUrl(raw, el) {
    if (raw == null) return '';
    try {
      return new URLCtor(String(raw), A(baseURIGet, el, [])).href;
    } catch (_) {
      return '';
    }
  }

  function resolveHref(a) {
    if (!a) return '';
    let raw = A(getAttr, a, ['href']);
    if (raw == null) raw = A(getAttr, a, ['xlink:href']);
    return resolveUrl(raw, a);
  }

  function formOf(submitter) {
    try {
      if (submitter.localName === 'button' && formGet) return A(formGet, submitter, []);
      if (submitter.localName === 'input' && inputFormGet) return A(inputFormGet, submitter, []);
    } catch (_) { /* ignore */ }
    return null;
  }

  // Destination of a click on a submit button (formaction > action > current page).
  function submitDestination(submitter) {
    const form = formOf(submitter);
    if (!form) return '';
    const fa = A(getAttr, submitter, ['formaction']);
    if (fa) return resolveUrl(fa, submitter);
    const action = A(getAttr, form, ['action']);
    if (action) return resolveUrl(action, form);
    try { return A(ownerDocGet, form, []).URL; } catch (_) { return ''; }
  }

  // Destination the user is visibly pointing at: link href or form action.
  function intentHref(el) {
    if (!el) return '';
    const a = closestDeep(el, LINK_SEL);
    if (a) return resolveHref(a);
    const sub = closestDeep(el, SUBMIT_SEL);
    if (sub) return submitDestination(sub);
    return '';
  }

  // Alpha of a computed background colour: "transparent", "rgb(...)", "rgba(r, g, b, a)" or
  // "color(srgb r g b / a)". Unknown formats count as opaque (never flag what we cannot read).
  function backgroundAlpha(color) {
    const c = String(color || '').trim();
    if (c === 'transparent') return 0;
    const slash = /\/\s*([\d.]+)(%?)\s*\)$/.exec(c);
    if (slash) return parseFloat(slash[1]) / (slash[2] ? 100 : 1);
    const m = /^rgba?\(([^)]*)\)$/.exec(c);
    if (!m) return 1;
    const parts = m[1].split(',');
    return parts.length === 4 ? parseFloat(parts[3]) : 1;
  }

  // Transparent / near-invisible layers covering a large part of the viewport: returns the layer
  // element (the clicked element or one of its ancestors), or null.
  function overlayElement(el) {
    let node = el;
    let depth = 0;
    while (node && node.nodeType === 1 && depth < 5) {
      const tag = node.localName;
      if (tag === 'body' || tag === 'html') break;
      let cs;
      let rect;
      try {
        const doc = A(ownerDocGet, node, []);
        const view = doc && doc.defaultView;
        cs = A(gcs, view || globalThis, [node]);
        rect = A(getRect, node, []);
        const vw = (view && view.innerWidth) || 1;
        const vh = (view && view.innerHeight) || 1;
        const big = rect.width * rect.height >= vw * vh * 0.35;
        if (big && (cs.position === 'fixed' || cs.position === 'absolute')) {
          if (parseFloat(cs.opacity) < 0.1) return node;
          // "Almost invisible" counts too: traps often use a faint tint (e.g. 5% red) to dodge exact checks.
          const faint = backgroundAlpha(cs.backgroundColor) < 0.15;
          if (faint && cs.backgroundImage === 'none' && A(childCountGet, node, []) === 0) {
            const text = A(textGet, node, []) || '';
            if (!text.trim()) return node;
          }
        }
        if (parseFloat(cs.opacity) < 0.05 && big) return node;
      } catch (_) {
        return null;
      }
      node = A(parentElGet, node, []);
      depth++;
    }
    return null;
  }

  const looksLikeOverlay = (el) => overlayElement(el) !== null;

  function snapshot(ev) {
    const el = elementFrom(ev);
    return { t: A(dateNow, Date, []), el, href: intentHref(el) };
  }

  function related(a, b) {
    if (!a || !b) return false;
    if (a === b) return true;
    try { return A(contains, a, [b]) || A(contains, b, [a]); } catch (_) { return false; }
  }

  /**
   * Describe a trusted click. `pre` is the pointerdown snapshot taken before page listeners ran,
   * which lets the policy notice links whose href was swapped between pointerdown and click.
   */
  function buildClick(kind, ev, pre) {
    const t = A(dateNow, Date, []);
    const el = elementFrom(ev);
    const hrefAtClick = intentHref(el);
    const usePre = pre && t - pre.t < 10000 && related(pre.el, el);
    const href = usePre ? pre.href : hrefAtClick;
    const overlay = !!el && looksLikeOverlay(el);
    const interactive = !!el && !overlay && !!closestDeep(el, INTERACTIVE_SEL);
    return {
      kind,
      t,
      href: String(href || '').slice(0, 2048),
      hrefAtClick: String(hrefAtClick || '').slice(0, 2048),
      interactive,
      overlay,
      button: ev.button | 0,
      mod: !!(ev.ctrlKey || ev.metaKey || ev.shiftKey),
    };
  }

  ns.dom = Object.freeze({
    elementFrom, closestDeep, resolveHref, resolveUrl, intentHref, submitDestination,
    looksLikeOverlay, overlayElement, snapshot, buildClick, hasAttr: (el, n) => A(hasAttr, el, [n]),
    getAttr: (el, n) => A(getAttr, el, [n]), LINK_SEL, SUBMIT_SEL,
  });
})();
