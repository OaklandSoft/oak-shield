// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — push-notification guard in the page's main world (phase 3). Registered for every
 * site except the ones the user allowed. New permission requests are answered "denied" without
 * showing the browser's prompt; sites that already have permission keep it (the browser's own
 * site settings manage those).
 */
(() => {
  'use strict';
  const G = globalThis;
  const A = Reflect.apply;
  const defineProperty = Object.defineProperty;
  const getDesc = Object.getOwnPropertyDescriptor;
  const PromiseCtor = Promise;
  const CustomEventCtor = CustomEvent;
  const nativeDispatch = EventTarget.prototype.dispatchEvent;
  const stringify = JSON.stringify;
  const myDocument = document;
  let reported = false;

  const masks = new WeakMap();
  const mask = (fn, name) => { masks.set(fn, 'function ' + name + '() { [native code] }'); return fn; };
  const prevToString = Function.prototype.toString;
  try {
    defineProperty(Function.prototype, 'toString', { value: mask(function toString() {
      const m = masks.get(this);
      return m !== undefined ? m : A(prevToString, this, arguments);
    }, 'toString'), writable: true, configurable: true, enumerable: false });
  } catch (_) { /* ignore */ }

  function report() {
    if (reported) return; // once per page is enough for the counter
    reported = true;
    try {
      const detail = A(stringify, JSON, [{ u: String(location.href).slice(0, 2048), r: 'push-blocked', k: 'safety' }]);
      A(nativeDispatch, myDocument, [new CustomEventCtor('oakshield:blocked', { detail })]);
    } catch (_) { /* ignore */ }
  }

  const N = G.Notification;
  const permGet = N && getDesc(N, 'permission') && getDesc(N, 'permission').get;
  const permission = () => { try { return A(permGet, N, []); } catch (_) { return 'default'; } };

  if (N && typeof N.requestPermission === 'function') {
    const native = N.requestPermission;
    defineProperty(N, 'requestPermission', { value: mask(function requestPermission(cb) {
      if (permission() === 'granted') return A(native, this, arguments);
      report();
      const result = 'denied';
      if (typeof cb === 'function') { try { cb(result); } catch (_) { /* ignore */ } }
      return PromiseCtor.resolve(result);
    }, 'requestPermission'), writable: true, configurable: true, enumerable: true });
  }

  const PM = G.PushManager && G.PushManager.prototype;
  const sub = PM && getDesc(PM, 'subscribe');
  if (sub && typeof sub.value === 'function') {
    const native = sub.value;
    defineProperty(PM, 'subscribe', { value: mask(function subscribe() {
      if (permission() === 'granted') return A(native, this, arguments);
      report();
      return PromiseCtor.reject(new DOMException('Registration failed - permission denied', 'NotAllowedError'));
    }, 'subscribe'), writable: true, configurable: true, enumerable: sub.enumerable });
  }
})();
