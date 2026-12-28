// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — the release notes shown in Settings → What's new. Pure data: the texts are message
// keys (_locales/en and _locales/es), newest version first, short and written for users; the full
// list is CHANGELOG.md. Every version of the extension has an entry (tests/unit/news.test.mjs).

export const NEWS = [
  { version: '1.9.0', date: '2026-12-21', added: ['news190Added1', 'news190Added2', 'news190Added3'] },
  { version: '1.8.1', date: '2026-12-20', fixed: ['news181Fixed1'] },
  { version: '1.8.0', date: '2026-12-19', added: ['news180Added1'], changed: ['news180Changed1'], fixed: ['news180Fixed1'] },
  { version: '1.7.0', date: '2026-12-19', changed: ['news170Changed1'], fixed: ['news170Fixed1'] },
  { version: '1.6.1', date: '2026-12-19', changed: ['news161Changed1'] },
  { version: '1.6.0', date: '2026-12-19', added: ['news160Added1', 'news160Added2', 'news160Added3', 'news160Added4'] },
  { version: '1.5.0', date: '2026-12-19', added: ['news150Added1'] },
  { version: '1.4.1', date: '2026-12-18', fixed: ['news141Fixed1'] },
  { version: '1.4.0', date: '2026-12-18', added: ['news140Added1'], fixed: ['news140Fixed1'] },
  { version: '1.3.0', date: '2026-12-16', added: ['news130Added1'], changed: ['news130Changed1'] },
  { version: '1.2.0', date: '2026-12-16', added: ['news120Added1'], changed: ['news120Changed1'] },
  { version: '1.1.0', date: '2026-12-15', changed: ['news110Changed1', 'news110Changed2'], fixed: ['news110Fixed1'] },
  { version: '1.0.1', date: '2026-12-13', added: ['news101Added1'] },
  { version: '1.0.0', date: '2026-12-13', intro: 'news100Intro' },
];

/** Groups of changes, in the order they are shown, with their heading's message key. */
export const NEWS_KINDS = [
  ['added', 'newsAdded'],
  ['changed', 'newsChanged'],
  ['fixed', 'newsFixed'],
  ['removed', 'newsRemoved'],
  ['security', 'newsSecurity'],
];

/** How many versions the section shows; older ones are in the changelog. */
export const NEWS_SHOWN = 5;

export const CHANGELOG_URL = 'https://github.com/OaklandSoft/oak-shield/blob/main/CHANGELOG.md';
export const CHANGELOG_URL_ES = 'https://github.com/OaklandSoft/oak-shield/blob/main/CHANGELOG.es.md';
