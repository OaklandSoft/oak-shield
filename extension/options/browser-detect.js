// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — which Chromium browser the safe browsing center is running in (pure; unit-tested).
// Brave hides its brand and is told apart by navigator.brave.isBrave(); the others by the brands of
// navigator.userAgentData, or by the user agent when there are none. A browser that looks like
// plain Chromium (Vivaldi, for one, does) cannot be told apart: it gets the general guide.

/**
 * @param {{ isBrave?: boolean, brands?: {brand: string}[], ua?: string }} agent
 * @returns {{ guide: string, name: string }} the guide to show and the browser's name ('' if unknown)
 */
export function detectFrom({ isBrave = false, brands = [], ua = '' } = {}) {
  if (isBrave) return { guide: 'brave', name: 'Brave' };
  const has = (re) => (brands || []).some((b) => b && re.test(String(b.brand)));
  const agent = String(ua || '');
  if (has(/^Microsoft Edge$/i) || /\bEdg(A|iOS)?\//.test(agent)) return { guide: 'edge', name: 'Microsoft Edge' };
  if (has(/^Opera( GX)?$/i) || /\bOPR\//.test(agent)) return { guide: 'other', name: 'Opera' };
  if (has(/^Google Chrome$/i)) return { guide: 'chrome', name: 'Google Chrome' };
  return { guide: 'other', name: '' };
}
