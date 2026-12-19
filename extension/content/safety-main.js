// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — anti-malware guard in the page's main world (phase 3). Registered for every site
 * (independent of the popup mode) while at least one of its protections is on; features the user
 * turned off are flagged by small files injected before it (content/flags/safety-off-*.js).
 *
 *  - ClickFix: script writes of dangerous commands to the clipboard (clipboard.writeText/write,
 *    execCommand('copy'), DataTransfer.setData) are replaced by a warning text. The user's own
 *    copy (Ctrl+C, context menu) is never touched.
 *  - Dangerous protocols (ms-msdt:, search-ms:, …): links, script navigations, frames.
 *  - Fake tech-support pages: forced fullscreen, keyboard/pointer lock, beforeunload loops,
 *    alert loops, history spam + scam text → everything undone and the trap disarmed.
 *
 * Blocks are reported to the isolated content script with the same event as the popup guard
 * (forgeable by the page, so they only ever feed the counter and the notices).
 */
(() => {
  'use strict';
  const G = globalThis;
  const S = G.__oakSafety;
  const off = G.__oakSafetyOff || {};
  // Interface language of the extension (flag file injected before this guard, see registration.js).
  const uiLang = G.__oakLang === 'es' ? 'es' : 'en';
  try { delete G.__oakSafety; } catch (_) { /* ignore */ }
  try { delete G.__oakSafetyOff; } catch (_) { /* ignore */ }
  try { delete G.__oakLang; } catch (_) { /* ignore */ }
  if (!S) return;
  const defineProperty = Object.defineProperty;

  const A = Reflect.apply;
  const { getOwnPropertyDescriptor } = Object;
  const dateNow = Date.now;
  const now = () => A(dateNow, Date, []);
  const CustomEventCtor = CustomEvent;
  const stringify = JSON.stringify;
  const nativeDispatch = EventTarget.prototype.dispatchEvent;
  const nativeAddListener = EventTarget.prototype.addEventListener;
  const PromiseCtor = Promise;
  const myDocument = document;
  const myWindow = window;
  const isTop = window === window.top;
  // Same language as OakShield's own notices (not the page's preferred language).
  const WARNING = uiLang === 'es'
    ? 'OakShield bloqueó un comando peligroso que esta página intentó copiar. Nunca pegues comandos de una web en Ejecutar (Win+R), PowerShell o una terminal.'
    : 'OakShield blocked a dangerous command this website tried to copy. Never paste commands from a website into Run (Win+R), PowerShell or a terminal.';

  const masks = new WeakMap();
  function mask(fn, name) { masks.set(fn, 'function ' + name + '() { [native code] }'); return fn; }
  // Report our wrappers as native code (the popup guard does the same; whichever runs second
  // keeps the first one's masks working because it falls back to the previous toString).
  const FP = Function.prototype;
  const prevToString = FP.toString;
  try {
    defineProperty(FP, 'toString', { value: mask(function toString() {
      const m = masks.get(this);
      return m !== undefined ? m : A(prevToString, this, arguments);
    }, 'toString'), writable: true, configurable: true, enumerable: false });
  } catch (_) { /* ignore */ }

  function wrapValue(obj, key, make) {
    const d = obj && getOwnPropertyDescriptor(obj, key);
    if (!d || typeof d.value !== 'function') return null;
    const native = d.value;
    defineProperty(obj, key, { value: mask(make(native), key), writable: d.writable, enumerable: d.enumerable, configurable: d.configurable });
    return native;
  }

  let reportWindow = -1;
  let reportsInWindow = 0;
  function report(url, reason) {
    const t = now();
    if (t - reportWindow >= 1000) { reportWindow = t; reportsInWindow = 0; }
    if (++reportsInWindow > 5) return;
    try {
      const detail = A(stringify, JSON, [{ u: String(url).slice(0, 2048), r: reason, k: 'safety' }]);
      A(nativeDispatch, myDocument, [new CustomEventCtor('oakshield:blocked', { detail })]);
    } catch (_) { /* ignore */ }
  }
  const here = () => { try { return myWindow.location.href; } catch (_) { return ''; } };

  // ===== ClickFix ===============================================================================
  if (!off.clickfix) {
    // Lure mode: OakShield found fake "verify you are human" steps in this tab (sent from the
    // isolated script). From then on anything the page copies by script is replaced, even a command
    // that does not look dangerous. A page sending this to itself only blocks its own copies.
    let lureMode = false;
    A(nativeAddListener, myWindow, ['oakshield:lure', () => { lureMode = true; }, { capture: true }]);
    const blocked = (text) => {
      if (typeof text !== 'string') return false;
      if (!(lureMode && text.length >= 4) && !S.isDangerousCommand(text)) return false;
      report(here(), 'clickfix');
      return true;
    };

    const CP = G.Clipboard && G.Clipboard.prototype;
    const nativeWriteText = CP && CP.writeText;
    if (CP) {
      wrapValue(CP, 'writeText', (native) => function writeText(data) {
        if (blocked(String(data))) return A(native, this, [WARNING]);
        return A(native, this, arguments);
      });
      wrapValue(CP, 'write', (native) => function write(items) {
        const self = this;
        const args = arguments;
        return new PromiseCtor((resolve, reject) => {
          (async () => {
            try {
              for (const item of Array.from(items || [])) {
                if (!item || !item.types || !Array.from(item.types).includes('text/plain')) continue;
                const blob = await item.getType('text/plain');
                if (blocked(await blob.text())) return A(nativeWriteText, self, [WARNING]);
              }
            } catch (_) { /* fall through to the native call, which reports its own errors */ }
            return A(native, self, args);
          })().then(resolve, reject);
        });
      });
    }

    // execCommand('copy'/'cut'): the copy event that follows is the script's, not the user's.
    let scriptCopy = 0;
    wrapValue(G.Document.prototype, 'execCommand', (native) => function execCommand(cmd) {
      const c = String(cmd || '').toLowerCase();
      if (c !== 'copy' && c !== 'cut') return A(native, this, arguments);
      scriptCopy++;
      try { return A(native, this, arguments); } finally { scriptCopy--; }
    });

    const DTP = G.DataTransfer && G.DataTransfer.prototype;
    if (DTP) {
      wrapValue(DTP, 'setData', (native) => function setData(type, data) {
        const t = String(type || '').toLowerCase();
        if ((t === 'text' || t === 'text/plain' || t === 'text/html' || t === 'url' || t === 'text/uri-list') && blocked(String(data))) {
          return A(native, this, [type, t === 'text/html' ? '' : WARNING]);
        }
        return A(native, this, arguments);
      });
    }

    function selectedText() {
      try {
        const el = /** @type {HTMLInputElement | HTMLTextAreaElement} */ (myDocument.activeElement);
        if (el && (el.localName === 'textarea' || el.localName === 'input') && typeof el.selectionStart === 'number') {
          return String(el.value).slice(el.selectionStart, el.selectionEnd);
        }
      } catch (_) { /* ignore */ }
      try { return String(myWindow.getSelection()); } catch (_) { return ''; }
    }

    const nativeSetData = DTP && DTP.setData;
    for (const type of ['copy', 'cut']) {
      A(nativeAddListener, myWindow, [type, (/** @type {ClipboardEvent} */ ev) => {
        if (!scriptCopy) return; // the user's own copy
        if (!blocked(selectedText())) return;
        try {
          A(nativeSetData, ev.clipboardData, ['text/plain', WARNING]);
          ev.preventDefault();
        } catch (_) { /* ignore */ }
      }, { capture: true }]);
    }
  }

  // ===== Dangerous protocols ===================================================================
  if (!off.protocols) {
    const isBad = (url) => typeof url === 'string' && S.isDangerousScheme(url);
    const blockUrl = (url) => { report(String(url).slice(0, 300), 'unsafe-protocol'); };

    // Links (real or synthetic clicks, any target), in this frame.
    A(nativeAddListener, myWindow, ['click', (ev) => {
      try {
        const path = ev.composedPath();
        for (const n of /** @type {Element[]} */ (path)) {
          if (n && (n.localName === 'a' || n.localName === 'area') && n.getAttribute) {
            const href = n.getAttribute('href') || '';
            if (isBad(href)) { ev.preventDefault(); ev.stopImmediatePropagation(); blockUrl(href); }
            return;
          }
        }
      } catch (_) { /* ignore */ }
    }, { capture: true }]);
    A(nativeAddListener, myWindow, ['auxclick', (ev) => {
      try {
        const target = /** @type {Element} */ (ev.target);
        const a = target && target.closest && target.closest('a[href],area[href]');
        if (a && isBad(a.getAttribute('href'))) { ev.preventDefault(); blockUrl(a.getAttribute('href')); }
      } catch (_) { /* ignore */ }
    }, { capture: true }]);

    // Script navigations of this frame (location.href = …, meta refresh, form actions).
    const nav = G.navigation;
    const NE = G.NavigateEvent;
    const ND = G.NavigationDestination;
    if (nav && NE && ND) {
      const g = (P, k) => { const d = getOwnPropertyDescriptor(P, k); return d && d.get; };
      const destGet = g(NE.prototype, 'destination');
      const urlGet = g(ND.prototype, 'url');
      const cancelableGet = g(G.Event.prototype, 'cancelable');
      const preventDefault = G.Event.prototype.preventDefault;
      if (destGet && urlGet) {
        A(nativeAddListener, nav, ['navigate', (e) => {
          try {
            const url = A(urlGet, A(destGet, e, []), []);
            if (isBad(url) && A(cancelableGet, e, [])) { A(preventDefault, e, []); blockUrl(url); }
          } catch (_) { /* ignore */ }
        }]);
      }
    }

    // window.open('ms-msdt:…') when the popup guard is off for this site.
    wrapValue(myWindow, 'open', (native) => function open(url) {
      if (isBad(String(url))) { blockUrl(url); return null; }
      return A(native, this, arguments);
    });

    // Frames pointed at a dangerous protocol (iframe.src = …, setAttribute, location of a frame).
    const IP = G.HTMLIFrameElement && G.HTMLIFrameElement.prototype;
    const srcDesc = IP && getOwnPropertyDescriptor(IP, 'src');
    if (srcDesc && srcDesc.set && srcDesc.configurable) {
      defineProperty(IP, 'src', {
        get: srcDesc.get,
        set: mask(function (v) { if (isBad(String(v))) { blockUrl(v); return; } return A(srcDesc.set, this, [v]); }, 'set src'),
        enumerable: srcDesc.enumerable, configurable: true,
      });
    }
    wrapValue(G.Element.prototype, 'setAttribute', (native) => function setAttribute(name, value) {
      const n = String(name).toLowerCase();
      if ((n === 'src' || n === 'href' || n === 'action' || n === 'data') && isBad(String(value))) {
        const tag = this.localName;
        if (tag === 'iframe' || tag === 'frame' || tag === 'embed' || tag === 'object' || tag === 'a' || tag === 'form' || tag === 'area') {
          blockUrl(value);
          return undefined;
        }
      }
      return A(native, this, arguments);
    });
    // Frames inserted with the protocol already in their markup.
    const scrub = (root) => {
      try {
        const list = root.querySelectorAll ? root.querySelectorAll('iframe[src],frame[src],embed[src],object[data]') : [];
        for (const f of [root, ...list]) {
          if (!f || !f.getAttribute) continue;
          const attr = f.localName === 'object' ? 'data' : 'src';
          const v = f.getAttribute(attr);
          // Removing the element cancels the frame's navigation (removing the attribute would not).
          if (v && isBad(v) && /^(iframe|frame|embed|object)$/.test(f.localName)) { f.remove(); blockUrl(v); }
        }
      } catch (_) { /* ignore */ }
    };
    const mo = new MutationObserver((records) => {
      for (const r of records) {
        for (const n of r.addedNodes) if (n.nodeType === 1) scrub(n);
        if (r.type === 'attributes' && r.target.nodeType === 1) scrub(r.target);
      }
    });
    const startObserver = () => mo.observe(myDocument, { subtree: true, childList: true, attributes: true, attributeFilter: ['src', 'data'] });
    try { startObserver(); } catch (_) { /* document not ready */ }
  }

  // ===== Fake tech-support pages ==============================================================
  if (!off.scam) {
    const sig = {};
    let scam = false;
    let checkTimer = 0;
    let checksLeft = 0;
    const alerts = [];
    const pushes = [];
    const contexts = [];
    const unloadGates = new WeakMap();

    function pageText() {
      try { return (myDocument.title || '') + ' ' + ((myDocument.body && myDocument.body.innerText) || ''); } catch (_) { return ''; }
    }

    function disarm() {
      try { if (myDocument.fullscreenElement) myDocument.exitFullscreen().catch(() => {}); } catch (_) { /* ignore */ }
      try { if (navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock(); } catch (_) { /* ignore */ }
      try { if (myDocument.pointerLockElement) myDocument.exitPointerLock(); } catch (_) { /* ignore */ }
      try { for (const m of /** @type {NodeListOf<HTMLMediaElement>} */ (myDocument.querySelectorAll('audio,video'))) { m.pause(); m.muted = true; } } catch (_) { /* ignore */ }
      for (const c of contexts) { try { c.suspend(); } catch (_) { /* ignore */ } }
      try { myWindow.onbeforeunload = null; } catch (_) { /* ignore */ }
    }

    function check() {
      if (scam) return;
      if (S.isTechScam(pageText(), sig)) {
        scam = true;
        disarm();
        report(here(), 'tech-scam');
      }
    }

    // A trap was used: check now and for a few seconds (the scary text may be drawn afterwards).
    function signal(name) {
      sig[name] = true;
      if (scam) { disarm(); return; }
      check();
      checksLeft = 10;
      if (!checkTimer) {
        checkTimer = setInterval(() => {
          check();
          if (scam || --checksLeft <= 0) { clearInterval(checkTimer); checkTimer = 0; }
        }, 1000);
      }
    }

    const EP = G.Element.prototype;
    for (const key of ['requestFullscreen', 'webkitRequestFullscreen', 'webkitRequestFullScreen']) {
      wrapValue(EP, key, (native) => function () {
        signal('fullscreen');
        if (scam) return key === 'requestFullscreen' ? PromiseCtor.reject(new DOMException('Blocked by OakShield', 'NotAllowedError')) : undefined;
        return A(native, this, arguments);
      });
    }
    wrapValue(EP, 'requestPointerLock', (native) => function requestPointerLock() {
      signal('pointerLock');
      if (scam) return undefined;
      return A(native, this, arguments);
    });
    const KP = G.Keyboard && G.Keyboard.prototype;
    if (KP) {
      wrapValue(KP, 'lock', (native) => function lock() {
        signal('keyboardLock');
        if (scam) return PromiseCtor.reject(new DOMException('Blocked by OakShield', 'NotAllowedError'));
        return A(native, this, arguments);
      });
    }
    for (const key of ['alert', 'confirm', 'prompt']) {
      wrapValue(myWindow, key, (native) => function () {
        const t = now();
        alerts.push(t);
        while (alerts.length && t - alerts[0] > 15000) alerts.shift();
        if (alerts.length >= 3) signal('alertLoop');
        if (scam) return key === 'confirm' ? false : key === 'prompt' ? null : undefined;
        return A(native, this, arguments);
      });
    }
    const HP = G.History && G.History.prototype;
    if (HP) {
      for (const key of ['pushState', 'replaceState']) {
        wrapValue(HP, key, (native) => function () {
          const t = now();
          pushes.push(t);
          while (pushes.length && t - pushes[0] > 3000) pushes.shift();
          if (pushes.length >= 10) signal('historySpam');
          return A(native, this, arguments);
        });
      }
    }
    // beforeunload ("Leave site?") loops: listeners pass through a gate that closes on a scam.
    const nativeRemove = EventTarget.prototype.removeEventListener;
    wrapValue(G.EventTarget.prototype, 'addEventListener', (native) => function addEventListener(type, fn) {
      if (this === myWindow && String(type).toLowerCase() === 'beforeunload' && fn) {
        sig.beforeunload = true;
        let gate = unloadGates.get(fn);
        if (!gate) {
          gate = function (ev) {
            if (scam) return undefined;
            return typeof fn === 'function' ? A(fn, this, [ev]) : fn.handleEvent(ev);
          };
          unloadGates.set(fn, gate);
        }
        const args = Array.from(arguments);
        args[1] = gate;
        return A(native, this, args);
      }
      return A(native, this, arguments);
    });
    wrapValue(G.EventTarget.prototype, 'removeEventListener', () => function removeEventListener(type, fn) {
      const args = Array.from(arguments);
      if (this === myWindow && String(type).toLowerCase() === 'beforeunload' && fn && unloadGates.has(fn)) args[1] = unloadGates.get(fn);
      return A(nativeRemove, this, args);
    });
    const obu = getOwnPropertyDescriptor(myWindow, 'onbeforeunload');
    if (obu && obu.set && obu.configurable) {
      defineProperty(myWindow, 'onbeforeunload', {
        get: obu.get,
        set: mask(function (fn) {
          if (typeof fn === 'function') sig.beforeunload = true;
          return A(obu.set, this, [typeof fn === 'function' ? function (ev) { return scam ? undefined : A(fn, this, [ev]); } : fn]);
        }, 'set onbeforeunload'),
        enumerable: obu.enumerable, configurable: true,
      });
    }
    // Traps set up while loading (beforeunload, autoplaying audio): look at the page once it is drawn.
    if (isTop) {
      A(nativeAddListener, myWindow, ['load', () => {
        setTimeout(() => { if (sig.beforeunload || sig.audio) check(); }, 1500);
      }]);
    }
    // Audio played automatically (looping "alarm" voices).
    const MP = G.HTMLMediaElement && G.HTMLMediaElement.prototype;
    if (MP) {
      wrapValue(MP, 'play', (native) => function play() {
        sig.audio = true;
        if (scam) return PromiseCtor.reject(new DOMException('Blocked by OakShield', 'NotAllowedError'));
        if (isTop) setTimeout(check, 1500);
        return A(native, this, arguments);
      });
    }
    for (const name of ['AudioContext', 'webkitAudioContext']) {
      const C = G[name];
      if (typeof C !== 'function') continue;
      try {
        const Wrapped = new Proxy(C, {
          construct(target, args, newTarget) {
            const ctx = Reflect.construct(target, args, newTarget);
            contexts.push(ctx);
            sig.audio = true;
            if (scam) { try { ctx.suspend(); } catch (_) { /* ignore */ } }
            return ctx;
          },
        });
        defineProperty(myWindow, name, { value: Wrapped, writable: true, configurable: true, enumerable: false });
      } catch (_) { /* ignore */ }
    }
  }
})();
