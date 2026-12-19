// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — optional PIN that protects the settings (phase 7). With a PIN set, every message
 * that changes a setting needs an unlocked window (5 minutes after typing the PIN in the popup,
 * the settings page or the warning page — extension pages only, never inside a web page, where
 * the page could read the keystrokes). The unlock window lives in chrome.storage.session, which
 * content scripts cannot read and which is cleared when the browser closes.
 *
 * Limits (said in the settings page): a PIN cannot stop anyone from disabling or removing the
 * extension in brave://extensions or edge://extensions.
 */
import { hashSecret, verifySecret, lockDuration, isValidPin, newRecoveryCode, normalizeRecovery, UNLOCK_MS } from './pin-core.js';

const PIN_KEY = 'pin';           // storage.local: { pin: hashRecord, recovery: hashRecord }
const LOCK_KEY = 'pinLock';      // storage.local: { failures, until }
const UNLOCK_KEY = 'oakPinUnlocked'; // storage.session: timestamp until which changes are allowed

let chain = Promise.resolve();
// Attempts are checked one at a time, so parallel guesses cannot slip past the lockout.
function serial(fn) {
  const run = chain.then(fn, fn);
  chain = run.catch(() => {});
  return run;
}

async function getPin() {
  const r = /** @type {Record<string, any>} */ (await chrome.storage.local.get(PIN_KEY)); // checked below
  const p = r[PIN_KEY];
  return p && typeof p === 'object' && p.pin ? p : null;
}

async function getLock() {
  const r = /** @type {Record<string, any>} */ (await chrome.storage.local.get(LOCK_KEY)); // checked below
  const l = r[LOCK_KEY];
  return { failures: Number(l && l.failures) || 0, until: Number(l && l.until) || 0 };
}

export async function isPinSet() {
  return !!(await getPin());
}

export async function isUnlocked() {
  if (!(await getPin())) return true;
  const r = await chrome.storage.session.get(UNLOCK_KEY);
  return Number(r[UNLOCK_KEY]) > Date.now();
}

/** Throws 'locked' when a PIN is set and has not been typed in the last few minutes. */
export async function requireUnlocked() {
  if (!(await isUnlocked())) throw new Error('locked');
}

export async function pinStatus() {
  const set = await isPinSet();
  const lock = await getLock();
  const r = await chrome.storage.session.get(UNLOCK_KEY);
  return {
    set,
    unlocked: set ? Number(r[UNLOCK_KEY]) > Date.now() : true,
    unlockedUntil: set ? Number(r[UNLOCK_KEY]) || 0 : 0,
    retryAt: lock.until > Date.now() ? lock.until : 0,
  };
}

async function grantUnlock() {
  await chrome.storage.session.set({ [UNLOCK_KEY]: Date.now() + UNLOCK_MS });
}

// Shared by PIN and recovery-code attempts: same counter, same waits.
async function attempt(check) {
  const lock = await getLock();
  if (lock.until > Date.now()) throw new Error('too many attempts');
  if (await check()) {
    await chrome.storage.local.remove(LOCK_KEY);
    return true;
  }
  const failures = lock.failures + 1;
  const wait = lockDuration(failures);
  await chrome.storage.local.set({ [LOCK_KEY]: { failures, until: wait ? Date.now() + wait : 0 } });
  throw new Error(wait ? 'too many attempts' : 'wrong pin');
}

export function unlock(pin) {
  return serial(async () => {
    const p = await getPin();
    if (!p) return { ok: true };
    await attempt(() => verifySecret(String(pin), p.pin));
    await grantUnlock();
    return { ok: true };
  });
}

export async function lock() {
  await chrome.storage.session.remove(UNLOCK_KEY);
  return { ok: true };
}

/** Sets or changes the PIN (changing needs the current unlock). Returns the new recovery code once. */
export function setPin(pin) {
  return serial(async () => {
    if (!isValidPin(pin)) throw new Error('invalid pin');
    await requireUnlocked();
    const recovery = newRecoveryCode();
    const record = { pin: await hashSecret(pin), recovery: await hashSecret(normalizeRecovery(recovery)) };
    await chrome.storage.local.set({ [PIN_KEY]: record });
    await chrome.storage.local.remove(LOCK_KEY);
    await grantUnlock();
    return { recovery };
  });
}

export function removePin() {
  return serial(async () => {
    await requireUnlocked();
    await chrome.storage.local.remove([PIN_KEY, LOCK_KEY]);
    await chrome.storage.session.remove(UNLOCK_KEY);
    return { ok: true };
  });
}

/** "Forgot PIN": the recovery code removes the PIN (the settings stay as they are). */
export function recoverPin(code) {
  return serial(async () => {
    const p = await getPin();
    if (!p) return { ok: true };
    await attempt(() => verifySecret(normalizeRecovery(code), p.recovery));
    await chrome.storage.local.remove([PIN_KEY, LOCK_KEY]);
    await chrome.storage.session.remove(UNLOCK_KEY);
    return { ok: true };
  });
}
