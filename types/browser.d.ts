// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// Types for "npm run typecheck" only (never part of the extension): browser features OakShield uses
// that the standard DOM types do not describe yet, or only in some browsers.

interface Navigator {
  /** Brave only. */
  brave?: { isBrave(): Promise<boolean> };
  /** User-Agent Client Hints (Chromium). */
  userAgentData?: { brands: { brand: string; version: string }[]; mobile?: boolean; platform?: string };
  /** Keyboard Lock API (Chromium). */
  keyboard?: { lock?(keys?: string[]): Promise<void>; unlock?(): void };
}
