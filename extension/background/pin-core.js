// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — PIN hashing and lockout rules (phase 7). Pure module (WebCrypto only, no chrome.*)
 * so Node unit tests can import it.
 *
 *   - PBKDF2-HMAC-SHA256, 16-byte random salt, 600 000 iterations (OWASP 2023), 32-byte key.
 *   - The recovery code (shown once) is hashed the same way; it only serves to remove the PIN.
 *   - Lockout: after 5 wrong attempts in a row, 30 s; each further wrong attempt doubles the wait,
 *     up to 1 hour. A right PIN resets the count. Kept in storage, so restarting does not help.
 */
export const PIN_ITERATIONS = 600000;
export const FREE_ATTEMPTS = 5;
export const BASE_LOCK_MS = 30000;
export const MAX_LOCK_MS = 60 * 60 * 1000;
export const UNLOCK_MS = 5 * 60 * 1000;
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I: easy to copy by hand

const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function isValidPin(pin) {
  return typeof pin === 'string' && pin.length >= 4 && pin.length <= 64 && !/[\u0000-\u001f]/.test(pin);
}

/** Recovery code like "ABCDE-FGHJK-LMNPQ-RSTUV" (20 symbols of 32 → 100 bits). */
export function newRecoveryCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  const chars = [...bytes].map((b) => RECOVERY_ALPHABET[b % 32]);
  return [0, 5, 10, 15].map((i) => chars.slice(i, i + 5).join('')).join('-');
}

export function normalizeRecovery(code) {
  return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

async function derive(secret, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
}

export async function hashSecret(secret, iterations = PIN_ITERATIONS) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: b64(salt), hash: b64(await derive(secret, salt, iterations)), iterations };
}

export async function verifySecret(secret, record) {
  if (!record || typeof record.salt !== 'string' || typeof record.hash !== 'string' || !(record.iterations > 0)) return false;
  const got = new Uint8Array(await derive(secret, unb64(record.salt), record.iterations));
  const want = unb64(record.hash);
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i]; // constant time
  return diff === 0;
}

/** Wait imposed after `failures` wrong attempts in a row (0 while attempts are free). */
export function lockDuration(failures) {
  if (failures < FREE_ATTEMPTS) return 0;
  return Math.min(MAX_LOCK_MS, BASE_LOCK_MS * 2 ** (failures - FREE_ATTEMPTS));
}
