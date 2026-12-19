// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — main-world guard. Runs inside the page's own JavaScript world at document_start,
 * before any page script, so it can wrap the APIs ad scripts use to open popups:
 *
 *   window.open · document.open(url, name, features) · synthetic clicks on links/submit buttons
 *   (HTMLElement.click / dispatchEvent) · form.submit / requestSubmit into a new window.
 *
 * It also protects same-origin iframes created on the fly (a common trick to grab a "clean"
 * window.open), by patching each new frame's window as soon as it exists.
 *
 * Everything lives in this closure. Natives are captured up front and called through
 * Reflect.apply so later prototype tampering by the page cannot redirect them. This layer is the
 * fast path; the background tab guard enforces the same policy where the page cannot reach.
 */
(() => {
  'use strict';
  const G = globalThis;
  const shared = G.__oakShared;
  const mode = G.__oakMode === 'strict' || G.__oakMode === 'ask' ? G.__oakMode : 'smart';
  try { delete G.__oakShared; } catch (_) { /* ignore */ }
  try { delete G.__oakMode; } catch (_) { /* ignore */ }
  if (!shared || !shared.policy || !shared.dom || !shared.site) return;
  const { policy, dom, site } = shared;

  // ---- captured natives -------------------------------------------------------------------
  const A = Reflect.apply;
  const { defineProperty, getOwnPropertyDescriptor } = Object;
  const dateNow = Date.now;
  const now = () => A(dateNow, Date, []);
  const URLCtor = URL;
  const ProxyCtor = Proxy;
  const CustomEventCtor = CustomEvent;
  const stringify = JSON.stringify;
  const wmGet = WeakMap.prototype.get;
  const wmSet = WeakMap.prototype.set;
  const wsHas = WeakSet.prototype.has;
  const wsAdd = WeakSet.prototype.add;
  const nativeDispatch = EventTarget.prototype.dispatchEvent;
  const nativeAddListener = EventTarget.prototype.addEventListener;
  const qsa = Element.prototype.querySelectorAll;
  const docQsa = Document.prototype.querySelectorAll;
  const fragQsa = DocumentFragment.prototype.querySelectorAll;
  const docQs = Document.prototype.querySelector;
  const ownerDocGet = getOwnPropertyDescriptor(Node.prototype, 'ownerDocument').get;
  const childCountGet = getOwnPropertyDescriptor(Element.prototype, 'childElementCount').get;
  const localNameGet = getOwnPropertyDescriptor(Element.prototype, 'localName').get;
  const myDocument = document;

  const masks = new WeakMap();      // our wrapper -> fake native source text
  const patched = new WeakSet();    // windows already protected

  let pre = null;        // pointerdown snapshot (before page listeners can mutate links)
  let lastClick = null;  // last trusted click description
  let reportWindow = -1; // start of the current 1-second reporting window
  let reportsInWindow = 0;
  let lastPopupAt = -1;  // when this page last opened a popup we allowed (tab-under detection)

  function mask(fn, name) {
    A(wmSet, masks, [fn, 'function ' + name + '() { [native code] }']);
    return fn;
  }

  function redefineValue(obj, key, value) {
    const d = getOwnPropertyDescriptor(obj, key);
    if (!d || !('value' in d)) return false;
    defineProperty(obj, key, { value, writable: d.writable, enumerable: d.enumerable, configurable: d.configurable });
    return true;
  }

  function redefineAccessor(obj, key, wrapGet, wrapSet) {
    const d = getOwnPropertyDescriptor(obj, key);
    if (!d || !d.configurable) return false;
    defineProperty(obj, key, {
      get: d.get && wrapGet ? mask(wrapGet(d.get), 'get ' + key) : d.get,
      set: d.set && wrapSet ? mask(wrapSet(d.set), 'set ' + key) : d.set,
      enumerable: d.enumerable,
      configurable: d.configurable,
    });
    return true;
  }

  // ---- decisions ----------------------------------------------------------------------------
  function sourceUrlOf(win) {
    try {
      const href = win.location.href;
      if (site.isWebUrl(href)) return href;
    } catch (_) { /* ignore */ }
    try {
      const o = win.origin;
      if (o && o !== 'null') return o + '/';
    } catch (_) { /* ignore */ }
    try { return myDocument.URL; } catch (_) { return ''; }
  }

  function decide(win, targetUrl) {
    const t = now();
    const d = policy.decidePopup({ mode, sourceUrl: sourceUrlOf(win), targetUrl, click: lastClick, now: t });
    if (d.verdict !== 'defer') return d;
    return policy.decideBlankPopup({ mode, click: lastClick, now: t });
  }

  function report(url, reason, kind) {
    // Up to 5 reports per second: bursts still add up, runaway loops cannot flood the extension.
    const t = now();
    if (t - reportWindow >= 1000) { reportWindow = t; reportsInWindow = 0; }
    if (++reportsInWindow > 5) return;
    try {
      const detail = A(stringify, JSON, [{ u: String(url).slice(0, 2048), r: reason, k: kind === 'redirect' ? 'redirect' : 'popup' }]);
      A(nativeDispatch, myDocument, [new CustomEventCtor('oakshield:blocked', { detail })]);
    } catch (_) { /* ignore */ }
  }

  // A stand-in for a blocked window: scripts that check `!w || w.closed` and then fall back to
  // redirecting the current tab see a "working" popup and do nothing harmful.
  function fakeWindow() {
    let proxy = null;
    const handler = {
      get(_t, prop) {
        if (prop === 'closed') return false;
        if (prop === 'then') return undefined;
        if (prop === Symbol.toPrimitive) return () => '';
        if (prop === 'toString' || prop === 'valueOf') return () => '[object Window]';
        if (prop === 'length') return 0;
        return proxy;
      },
      set() { return true; },
      has() { return true; },
      deleteProperty() { return true; },
      apply() { return proxy; },
      construct() { return proxy; },
    };
    proxy = new ProxyCtor(function () {}, handler);
    return proxy;
  }

  function resolve(raw, win) {
    if (raw === undefined || raw === null) return 'about:blank';
    const s = String(raw);
    if (s === '') return 'about:blank';
    try { return new URLCtor(s, win.document.baseURI).href; } catch (_) { return null; }
  }

  function effectiveTarget(el, own) {
    let t = own;
    if (!t) {
      try {
        const doc = A(ownerDocGet, el, []);
        const base = doc && A(docQs, doc, ['base[target]']);
        t = base ? dom.getAttr(base, 'target') : '';
      } catch (_) { t = ''; }
    }
    return String(t || ''); // frame names are case-sensitive; classifyTarget handles the keywords
  }

  // ---- loads into a named frame of this page (not popups) ---------------------------------
  // window.open(url, "name"), <form target="name"> and <a target="name"> load into the frame with
  // that name when the page has one; only otherwise do they open a new window. Searched from the
  // top of this page down (child frames only, so never the page itself). Named access on a window
  // returns its child frame of that name, also across origins. Index loops only: the page shares
  // this realm and could patch array methods. A page can only fool this into "frame exists":
  // window.open then double-checks what it got, and the background guard still judges new tabs.
  const MAX_FRAMES = 300;
  function namedFrameIn(win, name) {
    if (!name) return null;
    let root = win;
    try { root = win.top || win; } catch (_) { /* keep win */ }
    const queue = [root];
    let head = 0;
    while (head < queue.length && queue.length < MAX_FRAMES) {
      const w = queue[head++];
      let len = 0;
      try { len = w.length | 0; } catch (_) { len = 0; }
      if (len > MAX_FRAMES) len = MAX_FRAMES;
      let hit = null;
      try { hit = w[name]; } catch (_) { hit = null; }
      for (let i = 0; i < len; i++) {
        let c = null;
        try { c = w[i]; } catch (_) { c = null; }
        if (!c) continue;
        if (hit === c) return c;
        // A page variable can shadow the named access; same-origin frames also expose their name.
        try { if (c.name === name) return c; } catch (_) { /* cross-origin frame */ }
        queue[queue.length] = c;
      }
    }
    return null;
  }

  // Would this target open a new window? A named frame that exists in the page does not.
  function opensNewWindow(win, raw) {
    const t = policy.classifyTarget(raw);
    if (t.kind === 'self' || t.kind === 'up') return false;
    if (t.kind === 'named' && namedFrameIn(win, t.name)) return false;
    return true;
  }

  function checkForm(win, form, submitter) {
    let t = submitter ? dom.getAttr(submitter, 'formtarget') : null;
    if (!t) t = dom.getAttr(form, 'target');
    t = effectiveTarget(form, t);
    if (!opensNewWindow(win, t)) return false;
    let action = submitter ? dom.submitDestination(submitter) : '';
    if (!action) {
      const raw = dom.getAttr(form, 'action');
      action = raw ? dom.resolveUrl(raw, form) : sourceUrlOf(win);
    }
    const d = decide(win, action);
    if (d.verdict === 'block') { report(action, d.reason); return true; }
    return false;
  }

  // Should a script-triggered click on `el` be suppressed?
  function blocksSyntheticActivation(win, el) {
    if (!el || el.nodeType !== 1) return false;
    const a = dom.closestDeep(el, dom.LINK_SEL);
    if (a) {
      const href = dom.resolveHref(a);
      if (!href) return false;
      if (/^(blob|data):/i.test(href) && dom.hasAttr(a, 'download')) return false; // file save
      // Same tab (navigate guard) or a frame of this page: not a popup.
      if (!opensNewWindow(win, effectiveTarget(a, dom.getAttr(a, 'target')))) return false;
      const d = decide(win, href);
      if (d.verdict === 'block') { report(href, d.reason); return true; }
      return false;
    }
    const sub = dom.closestDeep(el, dom.SUBMIT_SEL);
    if (sub && sub.form) return checkForm(win, sub.form, sub);
    return false;
  }

  // ---- iframe protection ----------------------------------------------------------------------
  function tryProtect(w) {
    if (!w) return;
    try { protectWindow(w); } catch (_) { /* cross-origin or detached */ }
  }

  let contentWindowGet = null;

  function protectFramesIn(node) {
    if (!node || typeof node !== 'object') return;
    const nt = node.nodeType;
    try {
      if (nt === 1) {
        const tag = A(localNameGet, node, []);
        if ((tag === 'iframe' || tag === 'frame') && contentWindowGet) tryProtect(A(contentWindowGet, node, []));
        if (A(childCountGet, node, []) > 0) {
          const list = A(qsa, node, ['iframe,frame']);
          for (let i = 0; i < list.length; i++) tryProtect(A(contentWindowGet, list[i], []));
        }
      } else if (nt === 11 || nt === 9) {
        const list = A(nt === 11 ? fragQsa : docQsa, node, ['iframe,frame']);
        for (let i = 0; i < list.length; i++) tryProtect(A(contentWindowGet, list[i], []));
      }
    } catch (_) { /* ignore */ }
  }

  // ---- per-window patching -----------------------------------------------------------------
  function trackClicks(win) {
    const opts = { capture: true, passive: true };
    A(nativeAddListener, win, ['pointerdown', (ev) => { if (ev.isTrusted) pre = dom.snapshot(ev); }, opts]);
    const onClick = (ev) => { if (ev.isTrusted) lastClick = dom.buildClick(ev.type, ev, pre); };
    A(nativeAddListener, win, ['click', onClick, opts]);
    A(nativeAddListener, win, ['auxclick', onClick, opts]);
    A(nativeAddListener, win, ['contextmenu', onClick, opts]);
    if (mode === 'ask') {
      // Ask mode: the user's own plain click on a link/submit button that would open another
      // window is held as well (the browser would open it natively, without calling window.open).
      // Middle-click and Ctrl/Shift/Cmd+click are explicit "new tab" requests and pass.
      A(nativeAddListener, win, ['click', (/** @type {MouseEvent} */ ev) => {
        if (!ev.isTrusted || ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
        if (blocksSyntheticActivation(win, dom.elementFrom(ev))) ev.preventDefault();
      }, { capture: true }]);
    }
  }

  function protectWindow(win) {
    if (A(wsHas, patched, [win])) return;
    const nativeOpen = win.open; // throws for cross-origin windows -> caller ignores
    if (typeof nativeOpen !== 'function') return;
    A(wsAdd, patched, [win]);

    // Function.prototype.toString: report our wrappers as native code.
    const FP = win.Function.prototype;
    const realmToString = FP.toString;
    redefineValue(FP, 'toString', mask(function toString() {
      const m = A(wmGet, masks, [this]);
      return m !== undefined ? m : A(realmToString, this, arguments);
    }, 'toString'));

    // window.open
    const guardedOpen = mask(function open() {
      const target = resolve(arguments.length > 0 ? arguments[0] : undefined, win);
      if (target === null) return A(nativeOpen, win, arguments); // invalid URL: let the browser throw
      const d = decide(win, target);
      const t = policy.classifyTarget(arguments.length > 1 ? arguments[1] : '');
      const frame = t.kind === 'named' ? namedFrameIn(win, t.name) : null;
      if (frame) {
        // Loads into a frame of this page, not a popup. If a new window opened after all (the page
        // faked the frame's name), close it when it would have been blocked.
        const w = A(nativeOpen, win, arguments);
        if (w && w !== frame && d.verdict === 'block') {
          try { w.close(); } catch (_) { /* ignore */ }
          report(target, d.reason);
          return fakeWindow();
        }
        return w;
      }
      if (d.verdict === 'block') {
        report(target, d.reason);
        return fakeWindow();
      }
      lastPopupAt = now();
      return A(nativeOpen, win, arguments);
    }, 'open');
    redefineValue(win, 'open', guardedOpen);

    // document.open(url, name, features) is an alias of window.open
    const DP = win.Document.prototype;
    const nativeDocOpen = DP.open;
    redefineValue(DP, 'open', mask(function open() {
      if (arguments.length >= 3) return A(guardedOpen, win, [arguments[0], arguments[1], arguments[2]]);
      return A(nativeDocOpen, this, arguments);
    }, 'open'));

    // Script-driven clicks on links / submit buttons
    const HP = win.HTMLElement.prototype;
    const nativeClick = HP.click;
    redefineValue(HP, 'click', mask(function click() {
      if (blocksSyntheticActivation(win, this)) return undefined;
      return A(nativeClick, this, arguments);
    }, 'click'));

    const EP = win.EventTarget.prototype;
    const nativeWinDispatch = EP.dispatchEvent;
    redefineValue(EP, 'dispatchEvent', mask(function dispatchEvent(ev) {
      if (ev && typeof ev === 'object' && ev.type === 'click' && !ev.isTrusted &&
          blocksSyntheticActivation(win, this)) {
        return false;
      }
      return A(nativeWinDispatch, this, arguments);
    }, 'dispatchEvent'));

    // form.submit() / requestSubmit() into a new window
    const FormP = win.HTMLFormElement.prototype;
    const nativeSubmit = FormP.submit;
    const nativeRequestSubmit = FormP.requestSubmit;
    redefineValue(FormP, 'submit', mask(function submit() {
      if (checkForm(win, this, null)) return undefined;
      return A(nativeSubmit, this, arguments);
    }, 'submit'));
    if (typeof nativeRequestSubmit === 'function') {
      redefineValue(FormP, 'requestSubmit', mask(function requestSubmit(submitter) {
        if (checkForm(win, this, submitter && submitter.nodeType === 1 ? submitter : null)) return undefined;
        return A(nativeRequestSubmit, this, arguments);
      }, 'requestSubmit'));
    }

    // Frames: protect a frame's window the moment the page can reach it.
    for (const C of [win.HTMLIFrameElement, win.HTMLFrameElement]) {
      if (!C) continue;
      const P = C.prototype;
      const cwd = getOwnPropertyDescriptor(P, 'contentWindow');
      if (cwd && cwd.get && !contentWindowGet && C === HTMLIFrameElement) contentWindowGet = cwd.get;
      redefineAccessor(P, 'contentWindow', (get) => function () {
        const w = A(get, this, []);
        tryProtect(w);
        return w;
      });
      redefineAccessor(P, 'contentDocument', (get) => function () {
        const d = A(get, this, []);
        if (d) tryProtect(d.defaultView);
        return d;
      });
    }

    const NP = win.Node.prototype;
    const ElP = win.Element.prototype;
    const inserters = [
      [NP, 'appendChild'], [NP, 'insertBefore'], [NP, 'replaceChild'],
      [ElP, 'append'], [ElP, 'prepend'], [ElP, 'after'], [ElP, 'before'], [ElP, 'replaceWith'],
      [ElP, 'insertAdjacentElement'], [ElP, 'insertAdjacentHTML'],
    ];
    for (const [P, key] of inserters) {
      const native = P[key];
      if (typeof native !== 'function') continue;
      const htmlInsert = key === 'insertAdjacentHTML';
      redefineValue(P, key, mask(function () {
        const r = A(native, this, arguments);
        if (htmlInsert) {
          protectFramesIn(this.parentNode || this);
        } else {
          for (let i = 0; i < arguments.length; i++) protectFramesIn(arguments[i]);
        }
        return r;
      }, key));
    }
    for (const key of ['innerHTML', 'outerHTML']) {
      redefineAccessor(ElP, key, null, (set) => function (v) {
        const parent = key === 'outerHTML' ? this.parentNode : null;
        const r = A(set, this, [v]);
        protectFramesIn(parent || this);
        return r;
      });
    }

    trackClicks(win);
  }

  // ---- same-tab redirects of the top page (Navigation API) ------------------------------------
  // The navigate event fires for every navigation this document starts, before it happens, and
  // page-initiated ones can be cancelled. Getters are captured now so the page cannot lie later.
  function guardNavigations(win) {
    const nav = win.navigation;
    const NE = win.NavigateEvent;
    const ND = win.NavigationDestination;
    if (!nav || !NE || !ND) return;
    const g = (P, k) => { const d = getOwnPropertyDescriptor(P, k); return d && d.get; };
    const get = {
      cancelable: g(win.Event.prototype, 'cancelable'),
      type: g(NE.prototype, 'navigationType'),
      dest: g(NE.prototype, 'destination'),
      url: g(ND.prototype, 'url'),
      user: g(NE.prototype, 'userInitiated'),
      hash: g(NE.prototype, 'hashChange'),
      download: g(NE.prototype, 'downloadRequest'),
    };
    const preventDefault = win.Event.prototype.preventDefault;
    if (!get.cancelable || !get.type || !get.dest || !get.url) return;

    A(nativeAddListener, nav, ['navigate', (e) => {
      try {
        if (!A(get.cancelable, e, [])) return;
        const type = A(get.type, e, []);
        if (type !== 'push' && type !== 'replace') return;
        if (get.hash && A(get.hash, e, [])) return;
        if (get.download && A(get.download, e, []) !== null) return;
        const dest = A(get.url, A(get.dest, e, []), []);
        const d = policy.decideNavigation({
          mode, sourceUrl: sourceUrlOf(win), targetUrl: dest, click: lastClick, now: now(),
          userInitiated: get.user ? !!A(get.user, e, []) : false, lastPopupAt,
        });
        if (d.verdict === 'block') {
          A(preventDefault, e, []);
          report(dest, d.reason, 'redirect');
        }
      } catch (_) { /* never break navigation on our own error */ }
    }]);
  }

  protectWindow(window);
  if (window === window.top) guardNavigations(window);
})();
