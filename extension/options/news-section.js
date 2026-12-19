// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — Settings → What's new: the release notes that ship with the extension, and the dot
// in the menu after an update (until the section is opened; see background/news.js).
import { addRenderer, send, el, t } from './options.js';
import { NEWS, NEWS_KINDS, NEWS_SHOWN, CHANGELOG_URL, CHANGELOG_URL_ES } from './news-data.js';

// Elements by id: each page knows which kind of element each id is (input, button…).
const $ = (/** @type {string} */ id) => /** @type {any} */ (document.getElementById(id));
const lang = chrome.i18n.getUILanguage();
const current = chrome.runtime.getManifest().version;
const dateFormat = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

function renderNews() {
  $('news-dot').setAttribute('aria-label', t('newsNewTag'));
  $('news-dot').title = t('newsNewTag');
  $('news-current').textContent = '✓ ' + t('newsCurrent', [current]);
  $('news-all').href = /^es\b/i.test(lang) ? CHANGELOG_URL_ES : CHANGELOG_URL;
  const list = $('news-list');
  list.replaceChildren();
  for (const entry of NEWS.slice(0, NEWS_SHOWN)) {
    const release = el('div', { class: 'release' });
    const head = el('div', { class: 'release-head' });
    head.append(el('span', { class: 'release-version' }, entry.version));
    head.append(el('span', { class: 'release-date' }, dateFormat.format(new Date(entry.date + 'T00:00:00Z'))));
    if (entry.version === current) head.append(el('span', { class: 'release-tag' }, t('newsNewTag')));
    release.append(head);
    if (entry.intro) release.append(el('p', { class: 'release-intro' }, t(entry.intro)));
    for (const [kind, label] of NEWS_KINDS) {
      if (!entry[kind] || !entry[kind].length) continue;
      release.append(el('div', { class: 'release-kind' }, t(label)));
      const ul = el('ul');
      for (const key of entry[kind]) ul.append(el('li', {}, t(key)));
      release.append(ul);
    }
    list.append(release);
  }
}

// The dot after an update goes away once the section is opened.
let pending = null;
function seen() {
  if (!pending) return;
  pending = null;
  $('news-dot').hidden = true;
  send({ type: 'oak:newsSeen' }).catch(() => {});
}

renderNews();
addRenderer((state) => {
  pending = state.newsPending || null;
  $('news-dot').hidden = !pending;
  if (location.hash === '#news') seen();
});
window.addEventListener('hashchange', () => { if (location.hash === '#news') seen(); });
