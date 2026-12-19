// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — the settings page shows one section at a time (since 1.3.0). Each menu entry is a
// tab with its own address (#general, #pin, #news…), so links, the back button and the popup's
// "See what's new" land on the right one; the active tab is marked in the menu and in the title.
import { t } from './options.js';

const nav = document.getElementById('nav');
const links = [.../** @type {NodeListOf<HTMLAnchorElement>} */ (nav.querySelectorAll('a[href^="#"]'))];
const ids = links.map((a) => a.hash.slice(1));
const DEFAULT_TAB = 'general';
const baseTitle = 'OakShield – ' + t('optionsTitle');

function showTab() {
  const wanted = location.hash.slice(1);
  const id = ids.includes(wanted) ? wanted : DEFAULT_TAB;
  for (const sec of document.querySelectorAll('main > section')) sec.classList.toggle('tab-hidden', sec.id !== id);
  for (const a of links) {
    const on = a.hash === '#' + id;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  const active = links.find((a) => a.hash === '#' + id);
  document.title = baseTitle + ' – ' + active.textContent.trim();
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', showTab);
showTab();
